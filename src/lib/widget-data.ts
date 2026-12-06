import * as v from 'valibot';
import type { CalendarData } from './data-export';
import { isDateKey, type DateKey } from './calendar';
import type { FoodItemChange } from './nutrition';
import { omitDayEntry } from './records';
import { dateKeySchema, plainRecordSchema } from './validation';
import {
	WIDGETS,
	automatedExtraFor,
	validWidgetValue,
	widgetFor,
	type HourWidget,
	type HourWidgetData,
	type Widget,
	type WidgetData,
	type WidgetDataContext,
	type WidgetId,
	type WidgetInstance,
	type WidgetStorageData,
	type WidgetValues
} from './widgets';

export function widgetMapSchema<W extends Widget>(widgets: readonly W[]) {
	return plainRecordSchema(
		dateKeySchema,
		v.pipe(
			v.strictObject(
				Object.fromEntries(widgets.map((widget) => [widget.id, v.exactOptional(widget.schema)]))
			),
			v.check((day) => Object.keys(day).length > 0)
		)
	);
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
	return (
		(widget.kind === 'time' ? widgetValue(data, day, widget.id) : sleepWidgetDuration(data, day)) ?? 0
	);
}

export function sleepWidgetDuration(
	data: Pick<HourWidgetData, 'automated' | 'sleep'>,
	day: DateKey
): number | undefined {
	const sleep = widgetValue(data, day, 'sleep');
	const automated = data.automated[day]?.sleep !== undefined;
	return sleep && widgetFor('sleep').hasData(sleep, { automated })
		? (sleep.duration ?? undefined)
		: undefined;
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
	if (!isDateKey(day) || !validWidgetValue(id, value)) return data;
	const { storage } = widgetFor(id);
	const daily =
		'key' in storage ? { ...(data[storage.section][day] as object), [storage.key]: value } : value;
	return { ...data, [storage.section]: { ...data[storage.section], [day]: daily } };
}

export function applyNutritionChanges(
	data: CalendarData,
	day: DateKey,
	changes: readonly FoodItemChange[]
): CalendarData | undefined {
	const current = data.nutrition[day];
	const items = new Map(current?.map((item) => [item.id, item]));
	for (const change of changes) {
		switch (change.op) {
			case 'put':
				items.set(change.item.id, change.item);
				break;
			case 'patch': {
				const item = items.get(change.id);
				if (!item) return undefined;
				items.set(change.id, { ...item, ...change.fields });
				break;
			}
			case 'delete':
				items.delete(change.id);
		}
	}
	return current || items.size ? setWidgetValue(data, day, 'nutrition', [...items.values()]) : data;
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
