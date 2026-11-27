import type { CalendarData } from './data-export';
import { ERA_FIELDS, ERA_VALUE_KINDS } from './eras';
import { widgetBody } from './api-values';
import { FOOD_ITEM_FIELDS, type FoodItem } from './nutrition';
import { WIDGETS } from './widgets';
import { manualWidgetValue } from './widget-data';

export type ApiRequest = {
	url: string;
	method: 'PUT' | 'PATCH' | 'POST' | 'DELETE';
	body?: unknown;
};
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const keys = (a: object, b: object) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
const widgetSections = [
	...new Set(WIDGETS.map(({ storage }) => storage.section)),
	'automated'
] as const;

function patchObject<K extends string>(
	fields: readonly K[],
	read: (field: K) => unknown,
	changed: (field: K) => boolean
) {
	const entries = fields.filter(changed).map((field) => [field, read(field)]);
	return entries.length ? Object.fromEntries(entries) : undefined;
}

function diffById<T extends { id: string }>(
	before: readonly T[],
	after: readonly T[],
	onSave: (item: T, previous: T | undefined) => void,
	onDelete?: (item: T) => void
): T[] {
	const previous = new Map(before.map((item) => [item.id, item]));
	const nextIds = new Set(after.map((item) => item.id));
	for (const item of after) onSave(item, previous.get(item.id));
	const removed = before.filter((item) => !nextIds.has(item.id));
	if (onDelete) for (const item of removed) onDelete(item);
	return removed;
}

function nutritionItemRequests(url: string, before: FoodItem[], after: FoodItem[]): ApiRequest[] {
	const requests: ApiRequest[] = [];
	diffById(
		before,
		after,
		(item, old) => {
			const itemUrl = `${url}/items/${item.id}`;
			if (!old) requests.push({ url: itemUrl, method: 'PUT', body: item });
			else {
				const body = patchObject(
					FOOD_ITEM_FIELDS,
					(field) => item[field],
					(field) => old[field] !== item[field]
				);
				if (body) requests.push({ url: itemUrl, method: 'PATCH', body });
			}
		},
		({ id }) => requests.push({ url: `${url}/items/${id}`, method: 'DELETE' })
	);
	return requests;
}

// Diff local UI state into ordinary resource requests. Old values never go over the wire.
export function apiRequests(before: CalendarData, after: CalendarData): ApiRequest[] {
	const requests: ApiRequest[] = [];
	const add = (url: string, method: ApiRequest['method'], body?: unknown) =>
		requests.push({ url, method, body });
	if (before.timelineColor !== after.timelineColor)
		add('/api/settings/timeline-color', 'PUT', { color: after.timelineColor });
	const nextEraIds = new Set(after.eras.map(({ id }) => id));
	const removedEras = diffById(
		before.eras,
		after.eras,
		({ id, autoMarkedThrough, ...fields }, era) => {
			const active = autoMarkedThrough !== undefined;
			if (!era) add(`/api/eras/${id}`, 'PUT', { ...fields, active });
			else {
				const patch =
					patchObject(
						ERA_FIELDS,
						(field) => fields[field] ?? null,
						(field) => era[field] !== fields[field]
					) ?? {};
				if (active !== (era.autoMarkedThrough !== undefined)) patch.active = active;
				if (Object.keys(patch).length) add(`/api/eras/${id}`, 'PATCH', patch);
			}
		}
	);
	const marks = new Map<string, { mark: string[]; unmark: string[] }>();
	for (const date of keys(before.eraDays, after.eraDays)) {
		const old = before.eraDays[date] ?? {};
		const next = after.eraDays[date] ?? {};
		for (const id of keys(old, next)) {
			if (!nextEraIds.has(id)) continue;
			if (old[id]?.marked !== next[id]?.marked) {
				const edits = marks.get(id) ?? { mark: [], unmark: [] };
				edits[next[id]?.marked ? 'mark' : 'unmark'].push(date);
				marks.set(id, edits);
			}
			for (const kind of ERA_VALUE_KINDS) {
				const value = next[id]?.values?.[kind];
				if (old[id]?.values?.[kind] === value) continue;
				const url = `/api/days/${date}/eras/${id}/values/${kind}`;
				if (value === undefined) add(url, 'DELETE');
				else add(url, 'PUT', { value });
			}
		}
	}
	for (const [id, edits] of marks) add(`/api/eras/${id}/days`, 'PATCH', edits);
	for (const { id } of removedEras) add(`/api/eras/${id}`, 'DELETE');
	for (const { id } of WIDGETS) {
		const patch = patchObject(
			['visibility', 'skin'],
			(field) => after.layout.widgets[id][field],
			(field) => before.layout.widgets[id][field] !== after.layout.widgets[id][field]
		);
		if (patch) add(`/api/widgets/${id}`, 'PATCH', patch);
	}
	const removedMeasures = diffById(
		before.measures.definitions,
		after.measures.definitions,
		(measure, previous) => {
			if (!previous) add('/api/measures', 'POST', measure);
			else if (!equal(previous, measure))
				add(`/api/measures/${measure.id}`, 'PATCH', {
					name: measure.name,
					palette: measure.palette
				});
		}
	);
	const days = new Set<string>();
	for (const data of [before, after])
		for (const section of widgetSections)
			for (const day of Object.keys(data[section])) days.add(day);
	for (const day of days)
		for (const { id } of WIDGETS) {
			const url = `/api/days/${day}/widgets/${id}`;
			if (id === 'nutrition' && after.nutrition[day]) {
				const old = before.nutrition[day] ?? [];
				const next = after.nutrition[day];
				if (old.length || next.length) {
					requests.push(...nutritionItemRequests(url, old, next));
					continue;
				}
			}
			const old = manualWidgetValue(before, day, id);
			const next = manualWidgetValue(after, day, id);
			if (next !== undefined) {
				if (!equal(old, next)) add(url, 'PUT', widgetBody(id, next));
			} else if (
				before.automated[day]?.[id] !== undefined &&
				after.automated[day]?.[id] === undefined
			) {
				add(url, 'DELETE');
			} else if (old !== undefined) add(`${url}/manual`, 'DELETE');
		}
	for (const day of keys(before.emojis, after.emojis))
		if (before.emojis[day] !== after.emojis[day])
			add(`/api/days/${day}/emoji`, 'PUT', { emoji: after.emojis[day] ?? null });
	const nextMeasureIds = new Set(after.measures.definitions.map(({ id }) => id));
	for (const day of keys(before.measures.days, after.measures.days)) {
		const old = before.measures.days[day] ?? {},
			next = after.measures.days[day] ?? {};
		for (const id of keys(old, next)) {
			if (!nextMeasureIds.has(id) || equal(old[id], next[id])) continue;
			add(
				`/api/days/${day}/measures/${id}`,
				next[id] === undefined ? 'DELETE' : 'PUT',
				next[id] === undefined ? undefined : { value: next[id] }
			);
		}
	}
	diffById(
		before.reminders,
		after.reminders,
		(reminder, previous) => {
			if (!equal(previous, reminder)) add(`/api/reminders/${reminder.id}`, 'PUT', reminder);
		},
		({ id }) => add(`/api/reminders/${id}`, 'DELETE')
	);
	for (const { id } of removedMeasures) add(`/api/measures/${id}`, 'DELETE');
	return requests;
}
