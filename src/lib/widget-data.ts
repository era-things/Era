import type { CalendarData } from './data-export';
import { isDateKey, type DateKey } from './calendar';
import { omitDayEntry } from './records';
import { isRecord, normalizeDays } from './validation';
import {
	WIDGETS,
	validWidgetValue,
	widgetFor,
	type AutomatedExtra,
	type HourWidget,
	type HourWidgetData,
	type WidgetData,
	type WidgetDataContext,
	type WidgetId,
	type WidgetInstance,
	type WidgetStorageData,
	type WidgetValues
} from './widgets';

function automatedExtraFor(id: WidgetId): AutomatedExtra | undefined {
	const definition = widgetFor(id);
	return 'automatedExtra' in definition ? definition.automatedExtra : undefined;
}

export function manualWidgetValue<K extends WidgetId>(
	data: WidgetStorageData<K>,
	day: DateKey,
	id: K
): WidgetValues[K] | undefined {
	const storage = widgetFor(id).storage;
	// The definition and the required storage section are both selected by the same ID.
	const daily = data[storage.section as keyof WidgetStorageData<K>][day];
	return (
		'key' in storage
			? (daily as Record<string, WidgetValues[WidgetId]> | undefined)?.[storage.key]
			: daily
	) as WidgetValues[K] | undefined;
}

export function widgetValue<K extends WidgetId>(
	data: WidgetStorageData<K> & Pick<WidgetData, 'automated'>,
	day: DateKey,
	id: K
): WidgetValues[K] | undefined {
	const automated = data.automated[day]?.[id];
	return automated === undefined ? manualWidgetValue(data, day, id) : automated;
}

export function hourWidgetMinutes(data: HourWidgetData, day: DateKey, widget: HourWidget): number {
	if (widget.kind === 'time') return widgetValue(data, day, widget.id) ?? 0;
	const sleep = widgetValue(data, day, widget.id);
	const automated = data.automated[day]?.[widget.id] !== undefined;
	return sleep && widget.hasData(sleep, { automated }) ? (sleep.duration ?? 0) : 0;
}

export function normalizeAutomatedValues(value: unknown): CalendarData['automated'] {
	return normalizeDays(value, (entry) => {
		if (!isRecord(entry)) return;
		const values = WIDGETS.filter(({ id, valid }) => valid(entry[id])).map(
			({ id }) => [id, entry[id]] as const
		);
		if (values.length) return Object.fromEntries(values);
	});
}

export function setAutomatedWidgetValue<K extends WidgetId>(
	data: CalendarData,
	day: DateKey,
	id: K,
	value: WidgetValues[K]
): CalendarData {
	if (!isDateKey(day) || !validWidgetValue(id, value)) return data;
	return {
		...data,
		automated: { ...data.automated, [day]: { ...data.automated[day], [id]: value } }
	};
}

export const isAttached = (data: WidgetData, day: DateKey, id: WidgetId) =>
	widgetValue(data, day, id) !== undefined;

export function isVisible<K extends WidgetId>(data: WidgetData, day: DateKey, id: K) {
	const { visibility } = data.layout.widgets[id];
	if (visibility === 'pinned') return true;
	if (visibility === 'hidden') return false;
	const value = widgetValue(data, day, id);
	if (value === undefined) return false;
	if (visibility === 'available') return true;
	const automated = data.automated[day]?.[id] !== undefined;
	const extra = automatedExtraFor(id);
	const hasData = widgetFor(id).hasData as (
		value: WidgetValues[K],
		context: WidgetDataContext
	) => boolean;
	return hasData(value, {
		automated,
		screenApps: automated && extra ? data[extra.section][day] : undefined
	});
}

export const canAttachWidget = (data: WidgetData, day: DateKey, id: WidgetId) =>
	data.layout.widgets[id].visibility === 'available' && !isAttached(data, day, id);

export function dayWidget(data: WidgetData, day: DateKey, id: WidgetId): WidgetInstance {
	const value = widgetValue(data, day, id);
	const extra = automatedExtraFor(id);
	return {
		id,
		kind: widgetFor(id).kind,
		definition: widgetFor(id),
		skin: data.layout.widgets[id].skin,
		value: value === undefined ? widgetFor(id).initial : value,
		...(extra && data.automated[day]?.[id] !== undefined
			? { screenApps: data[extra.section][day] }
			: {})
	} as WidgetInstance;
}

export function setWidgetValue<T extends WidgetData, K extends WidgetId>(
	data: T,
	day: DateKey,
	id: K,
	value: WidgetValues[K]
): T {
	const definition = widgetFor(id);
	if (!isDateKey(day) || !definition.valid(value)) return data;
	const storage = definition.storage;
	const daily =
		'key' in storage ? { ...(data[storage.section][day] as object), [storage.key]: value } : value;
	return { ...data, [storage.section]: { ...data[storage.section], [day]: daily } };
}

export const attachWidget = <T extends WidgetData>(data: T, day: DateKey, id: WidgetId) =>
	canAttachWidget(data, day, id)
		? setWidgetValue(data, day, id, widgetFor(id).initial as WidgetValues[WidgetId])
		: data;

export function clearManualWidgetValue<T extends WidgetData>(
	data: T,
	day: DateKey,
	id: WidgetId
): T {
	const storage = widgetFor(id).storage;
	if ('key' in storage) {
		return {
			...data,
			[storage.section]: omitDayEntry(
				data[storage.section] as Record<DateKey, Record<string, unknown>>,
				day,
				storage.key
			)
		};
	}
	const days = { ...data[storage.section] };
	delete days[day];
	return { ...data, [storage.section]: days };
}

export function removeWidgetValue(data: CalendarData, day: DateKey, id: WidgetId): CalendarData {
	let next = clearManualWidgetValue(data, day, id);
	const extra = automatedExtraFor(id);
	if (extra && Object.hasOwn(data[extra.section], day)) {
		const extraDays = { ...data[extra.section] };
		delete extraDays[day];
		next = { ...next, [extra.section]: extraDays };
	}
	if (data.automated[day]?.[id] === undefined) return next;
	return { ...next, automated: omitDayEntry(data.automated, day, id) };
}
