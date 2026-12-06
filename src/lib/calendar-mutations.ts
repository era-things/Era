import * as v from 'valibot';
import type { BackdropColorEffect, BackdropColorMode, BackdropColorPeriod } from './backdrop-color';
import { isDateKey, type DateKey } from './calendar';
import type { CalendarData } from './data-export';
import { widgetBody } from './api-values';
import { setDayIcon } from './day-icons';
import type { EraIcon } from './era-icons';
import {
	ERA_FIELDS,
	setEraMarks,
	setEraValue,
	type Era,
	type EraValueKind,
	type EraValues
} from './eras';
import {
	clearActiveLocation,
	LOCATION_FIELDS,
	removeLocationFromDays,
	setLocationDays,
	type Location
} from './locations';
import { removeMeasure, setDayMeasure, type Measure, type MeasureValue } from './measures';
import { nutritionBatchSchema, type FoodItemChange } from './nutrition';
import { removeNestedEntry, upsertById } from './records';
import { setReminderCompleted, type Reminder } from './reminders';
import { applyNutritionChanges, attachWidget, manualWidgetValue, setWidgetValue } from './widget-data';
import {
	setWidgetSettings,
	widgetFor,
	type WidgetId,
	type WidgetSettings,
	type WidgetSkin,
	type WidgetValues
} from './widgets';

export type ApiRequest = {
	url: string;
	method: 'PUT' | 'PATCH' | 'POST' | 'DELETE';
	body?: unknown;
	replaceQueued?: true;
};
export type MutationResult = { data: CalendarData; requests: ApiRequest[] };

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedFields<K extends string>(
	fields: readonly K[],
	before: Partial<Record<K, unknown>>,
	after: Partial<Record<K, unknown>>,
	missing?: null
) {
	const entries = fields
		.filter((field) => !equal(before[field], after[field]))
		.map((field) => [field, after[field] === undefined ? missing : after[field]]);
	return entries.length ? Object.fromEntries(entries) : undefined;
}

export function mutateTimelineColor(data: CalendarData, timelineColor: string): MutationResult {
	if (data.timelineColor === timelineColor) return { data, requests: [] };
	return {
		data: { ...data, timelineColor },
		requests: [{ url: '/api/settings/timeline-color', method: 'PUT', body: { color: timelineColor } }]
	};
}

export function mutateBackdropColorVariation(data: CalendarData, variation: number): MutationResult {
	if (data.backdropColorVariation === variation) return { data, requests: [] };
	return {
		data: { ...data, backdropColorVariation: variation },
		requests: [{
			url: '/api/settings/backdrop-color-variation',
			method: 'PUT',
			body: { variation },
			replaceQueued: true
		}]
	};
}

export function mutateBackdropColorMode(data: CalendarData, mode: BackdropColorMode): MutationResult {
	if (data.backdropColorMode === mode) return { data, requests: [] };
	return {
		data: { ...data, backdropColorMode: mode },
		requests: [{ url: '/api/settings/backdrop-color-mode', method: 'PUT', body: { mode } }]
	};
}

export function mutateBackdropColorPeriod(
	data: CalendarData,
	period: BackdropColorPeriod
): MutationResult {
	if (data.backdropColorPeriod === period) return { data, requests: [] };
	return {
		data: { ...data, backdropColorPeriod: period },
		requests: [{ url: '/api/settings/backdrop-color-period', method: 'PUT', body: { period } }]
	};
}

export function mutateBackdropColorEffect(
	data: CalendarData,
	effect: BackdropColorEffect
): MutationResult {
	if (data.backdropColorEffect === effect) return { data, requests: [] };
	return {
		data: { ...data, backdropColorEffect: effect },
		requests: [{ url: '/api/settings/backdrop-color-effect', method: 'PUT', body: { effect } }]
	};
}

export function mutateSaveEra(data: CalendarData, era: Era): MutationResult {
	const previous = data.eras.find((item) => item.id === era.id);
	const { id, autoMarkedThrough, ...fields } = era;
	const active = autoMarkedThrough !== undefined;
	const requests: ApiRequest[] = [];
	if (!previous) {
		requests.push({ url: `/api/eras/${id}`, method: 'PUT', body: { ...fields, active } });
	} else {
		const patch = changedFields(ERA_FIELDS, previous, fields, null) ?? {};
		if (active !== (previous.autoMarkedThrough !== undefined)) patch.active = active;
		if (Object.keys(patch).length)
			requests.push({ url: `/api/eras/${id}`, method: 'PATCH', body: patch });
	}
	return {
		data: { ...data, eras: upsertById(data.eras, era) },
		requests
	};
}

export function mutateDeleteEra(data: CalendarData, id: string): MutationResult {
	if (!data.eras.some((era) => era.id === id)) return { data, requests: [] };
	return {
		data: {
			...data,
			eras: data.eras.filter((era) => era.id !== id),
			eraDays: removeNestedEntry(data.eraDays, id)
		},
		requests: [{ url: `/api/eras/${id}`, method: 'DELETE' }]
	};
}

export function mutateSaveLocation(data: CalendarData, location: Location): MutationResult {
	const previous = data.locations.find((item) => item.id === location.id);
	const { id, autoMarkedThrough, ...fields } = location;
	const active = autoMarkedThrough !== undefined;
	const requests: ApiRequest[] = [];
	if (!previous) {
		requests.push({ url: `/api/locations/${id}`, method: 'PUT', body: { ...fields, active } });
	} else {
		const patch = changedFields(LOCATION_FIELDS, previous, fields, null) ?? {};
		if (active !== (previous.autoMarkedThrough !== undefined)) patch.active = active;
		if (Object.keys(patch).length)
			requests.push({ url: `/api/locations/${id}`, method: 'PATCH', body: patch });
	}
	const baseLocations = active ? clearActiveLocation(data.locations, id) : data.locations;
	return {
		data: {
			...data,
			locations: upsertById(baseLocations, location),
			locationDays: active
				? setLocationDays(data.locationDays, id, [autoMarkedThrough])
				: data.locationDays
		},
		requests
	};
}

export function mutateDeleteLocation(data: CalendarData, id: string): MutationResult {
	if (!data.locations.some((location) => location.id === id)) return { data, requests: [] };
	return {
		data: {
			...data,
			locations: data.locations.filter((location) => location.id !== id),
			locationDays: removeLocationFromDays(data.locationDays, id)
		},
		requests: [{ url: `/api/locations/${id}`, method: 'DELETE' }]
	};
}

export function mutateLocationDays(
	data: CalendarData,
	locationId: string | null,
	dates: readonly DateKey[],
	today?: DateKey
): MutationResult {
	const target = locationId ?? undefined;
	const changed = [...new Set(dates)].filter(
		(day) => isDateKey(day) && data.locationDays[day] !== target
	);
	if (!changed.length) return { data, requests: [] };
	const locationDays = setLocationDays(data.locationDays, locationId, changed);
	const locations =
		today && changed.includes(today)
			? clearActiveLocation(data.locations, locationDays[today])
			: data.locations;
	return {
		data: { ...data, locations, locationDays },
		requests: [{ url: '/api/locations/days', method: 'PATCH', body: { locationId, dates: changed } }]
	};
}

export function mutateEraMarks(
	data: CalendarData,
	id: string,
	mark: DateKey[],
	unmark: DateKey[]
): MutationResult {
	const unmarkedDays = new Set(unmark);
	const marking = mark.filter((day) => !unmarkedDays.has(day) && !data.eraDays[day]?.[id]?.marked);
	// History can unmark dates outside the timeline range currently cached by the browser.
	const unmarking = [...unmarkedDays];
	if (!marking.length && !unmarking.length) return { data, requests: [] };
	return {
		data: { ...data, eraDays: setEraMarks(data.eraDays, id, marking, unmarking) },
		requests: [
			{ url: `/api/eras/${id}/days`, method: 'PATCH', body: { mark: marking, unmark: unmarking } }
		]
	};
}

export function mutateEraValue<K extends EraValueKind>(
	data: CalendarData,
	day: DateKey,
	id: string,
	kind: K,
	value: EraValues[K] | null
): MutationResult {
	const previous = data.eraDays[day]?.[id]?.values?.[kind];
	const next = value === null ? undefined : value;
	if (previous === next) return { data, requests: [] };
	return {
		data: { ...data, eraDays: setEraValue(data.eraDays, day, id, kind, value) },
		requests: [
			value === null
				? { url: `/api/days/${day}/eras/${id}/values/${kind}`, method: 'DELETE' }
				: { url: `/api/days/${day}/eras/${id}/values/${kind}`, method: 'PUT', body: { value } }
		]
	};
}

export function mutateWidgetSettings<K extends WidgetId>(
	data: CalendarData,
	id: K,
	patch: Partial<WidgetSettings<WidgetSkin<NoInfer<K>>>>
): MutationResult {
	const layout = setWidgetSettings(data.layout, id, patch);
	const changed = changedFields(
		['visibility', 'skin'],
		data.layout.widgets[id],
		layout.widgets[id]
	);
	if (!changed) return { data, requests: [] };
	return {
		data: { ...data, layout },
		requests: [{ url: `/api/widgets/${id}`, method: 'PATCH', body: changed }]
	};
}

export function mutateWidgetValue<K extends WidgetId>(
	data: CalendarData,
	day: DateKey,
	id: K,
	value: WidgetValues[K]
): MutationResult {
	const next = setWidgetValue(data, day, id, value);
	if (next === data) return { data, requests: [] };
	const old = manualWidgetValue(data, day, id);
	if (old === value || (typeof value === 'object' && equal(old, value)))
		return { data, requests: [] };
	return {
		data: next,
		requests: [
			{
				url: `/api/days/${day}/widgets/${id}`,
				method: 'PUT',
				body: widgetBody(id, value),
				...(widgetFor(id).kind === 'note' ? { replaceQueued: true } : {})
			}
		]
	};
}

export function mutateNutrition(
	data: CalendarData,
	day: DateKey,
	changes: readonly FoodItemChange[]
): MutationResult | undefined {
	const body = { changes };
	if (!isDateKey(day) || !v.is(nutritionBatchSchema, body)) return undefined;
	const next = applyNutritionChanges(data, day, changes);
	if (!next) return undefined;
	return {
		data: next,
		requests: [{ url: `/api/days/${day}/widgets/nutrition/items`, method: 'PATCH', body }]
	};
}

export function mutateAttachWidget(data: CalendarData, day: DateKey, id: WidgetId): MutationResult {
	const next = attachWidget(data, day, id);
	if (next === data) return { data, requests: [] };
	return {
		data: next,
		requests: [
			{
				url: `/api/days/${day}/widgets/${id}`,
				method: 'PUT',
				body: widgetBody(id, widgetFor(id).initial as WidgetValues[WidgetId])
			}
		]
	};
}

export function mutateDayIcon(data: CalendarData, day: DateKey, icon: EraIcon | null): MutationResult {
	const dayIcons = setDayIcon(data.dayIcons, day, icon);
	if (dayIcons === data.dayIcons) return { data, requests: [] };
	return {
		data: { ...data, dayIcons },
		requests: [{ url: `/api/days/${day}/icon`, method: 'PUT', body: { icon } }]
	};
}

export function mutateSaveMeasure(data: CalendarData, measure: Measure): MutationResult | undefined {
	const previous = data.measures.definitions.find((m) => m.id === measure.id);
	if (previous && previous.type !== measure.type) return undefined;
	if (previous && equal(previous, measure)) return { data, requests: [] };
	return {
		data: {
			...data,
			measures: {
				...data.measures,
				definitions: upsertById(data.measures.definitions, measure)
			}
		},
		requests: [
			previous
				? {
						url: `/api/measures/${measure.id}`,
						method: 'PATCH',
						body: { name: measure.name, palette: measure.palette }
					}
				: { url: '/api/measures', method: 'POST', body: measure }
		]
	};
}

export function mutateDeleteMeasure(data: CalendarData, id: string): MutationResult {
	if (!data.measures.definitions.some((m) => m.id === id)) return { data, requests: [] };
	return {
		data: { ...data, measures: removeMeasure(data.measures, id) },
		requests: [{ url: `/api/measures/${id}`, method: 'DELETE' }]
	};
}

export function mutateDayMeasure(
	data: CalendarData,
	day: DateKey,
	id: string,
	value?: MeasureValue
): MutationResult {
	const measures = setDayMeasure(data.measures, day, id, value);
	if (measures === data.measures || equal(data.measures.days[day]?.[id], measures.days[day]?.[id]))
		return { data, requests: [] };
	return {
		data: { ...data, measures },
		requests: [
			value === undefined
				? { url: `/api/days/${day}/measures/${id}`, method: 'DELETE' }
				: { url: `/api/days/${day}/measures/${id}`, method: 'PUT', body: { value } }
		]
	};
}

export function mutateSaveReminder(data: CalendarData, reminder: Reminder): MutationResult {
	const previous = data.reminders.find((r) => r.id === reminder.id);
	if (equal(previous, reminder)) return { data, requests: [] };
	return {
		data: { ...data, reminders: upsertById(data.reminders, reminder) },
		requests: [{ url: `/api/reminders/${reminder.id}`, method: 'PUT', body: reminder }]
	};
}

export function mutateDeleteReminder(data: CalendarData, id: string): MutationResult {
	if (!data.reminders.some((r) => r.id === id)) return { data, requests: [] };
	return {
		data: { ...data, reminders: data.reminders.filter((r) => r.id !== id) },
		requests: [{ url: `/api/reminders/${id}`, method: 'DELETE' }]
	};
}

export function mutateCompleteReminder(
	data: CalendarData,
	day: DateKey,
	id: string,
	completed: boolean
): MutationResult {
	const existing = data.reminders.find((r) => r.id === id);
	if (!existing) return { data, requests: [] };
	return mutateSaveReminder(data, setReminderCompleted(existing, day, completed));
}
