import * as v from 'valibot';
import { addDays, daysBetween, isDateKey, type DateKey } from './calendar';
import { durationSchema, formatDuration } from './duration';
import { paletteFor, paletteIdSchema, type PaletteId } from './measures';
import {
	dateKeySchema,
	plainRecordSchema,
	resourceIdSchema,
	storedTrimmedString
} from './validation';

export const ERA_LINKED_VALUES = {
	none: 'None',
	boolean: 'Boolean',
	number: 'Number',
	hours: 'Hours'
} as const;
export type EraLinkedValue = keyof typeof ERA_LINKED_VALUES;
export type EraValues = Required<v.InferOutput<typeof eraValuesSchema>>;
export type EraValueKind = keyof EraValues;
export type EraNumberRange = { min: number; max: number };
export const ERA_NAME_LIMIT = 80;
export const ERA_DESCRIPTION_LIMIT = 4000;
export const ERA_FIELDS = ['name', 'description', 'archived', 'palette', 'linkedValue'] as const;

export const eraSchema = v.pipe(
	v.strictObject({
		id: resourceIdSchema,
		name: storedTrimmedString(1, ERA_NAME_LIMIT),
		description: storedTrimmedString(0, ERA_DESCRIPTION_LIMIT),
		archived: v.boolean(),
		linkedValue: v.picklist(['none', 'boolean', 'number', 'hours']),
		palette: v.exactOptional(paletteIdSchema),
		autoMarkedThrough: v.exactOptional(dateKeySchema)
	}),
	v.check((era) => !era.archived || era.autoMarkedThrough === undefined)
);
export type Era = v.InferOutput<typeof eraSchema>;

export const eraValuesSchema = v.pipe(
	v.strictObject({
		boolean: v.exactOptional(v.boolean()),
		number: v.exactOptional(v.pipe(v.number(), v.finite())),
		hours: v.exactOptional(durationSchema)
	}),
	v.check((values) => Object.keys(values).length > 0)
);

export const eraDaySchema = v.pipe(
	v.strictObject({
		marked: v.exactOptional(v.literal(true)),
		values: v.exactOptional(eraValuesSchema)
	}),
	v.check((entry) => entry.marked === true || entry.values !== undefined)
);
export type EraDay = v.InferOutput<typeof eraDaySchema>;
export type EraDays = Record<DateKey, Record<string, EraDay>>;

export const erasSchema = v.pipe(
	v.array(eraSchema),
	v.check((eras) => new Set(eras.map((e) => e.id)).size === eras.length)
);

export const eraDaysSchema = plainRecordSchema(
	dateKeySchema,
	v.pipe(
		plainRecordSchema(resourceIdSchema, eraDaySchema),
		v.check((day) => Object.keys(day).length > 0)
	)
);

export const eraPalette = (era: Pick<Era, 'palette'>) => paletteFor(era.palette ?? 'green');

export const ERA_VALUE_KINDS = Object.keys(eraValuesSchema.entries) as EraValueKind[];
export function isEraValueKind(kind: unknown): kind is EraValueKind {
	return typeof kind === 'string' && Object.hasOwn(eraValuesSchema.entries, kind);
}
export function isEraValue<K extends EraValueKind>(kind: K, value: unknown): value is EraValues[K] {
	return v.is(eraValuesSchema.entries[kind].wrapped, value);
}

export function eraValueLabel(kind: EraLinkedValue, entry: EraDay): string {
	if (kind === 'none') return '';
	const value = entry.values?.[kind];
	if (value === undefined) return '';
	if (typeof value === 'boolean') return value ? 'On' : 'Off';
	return kind === 'hours' ? formatDuration(value) : String(value);
}

export function eraStats(kind: EraLinkedValue, entries: Iterable<EraDay>) {
	if (kind === 'none') return;
	if (kind === 'boolean') {
		let on = 0;
		let count = 0;
		for (const entry of entries) {
			const value = entry.values?.boolean;
			if (value !== undefined) {
				count++;
				if (value) on++;
			}
		}
		return count ? { kind, on, count } : undefined;
	}
	const values: number[] = [];
	for (const entry of entries) {
		const value = entry.values?.[kind];
		if (value !== undefined) values.push(value);
	}
	if (!values.length) return;
	let total = 0;
	let min = values[0];
	let max = min;
	for (const value of values) {
		total += value;
		min = Math.min(min, value);
		max = Math.max(max, value);
	}
	const average = Number.isFinite(total)
		? total / values.length
		: values.reduce((sum, value) => sum + value / values.length, 0);
	return { kind, total, average, min, max, count: values.length };
}

export function eraNumberRange(entries: Iterable<EraDay>): EraNumberRange | undefined {
	let range: EraNumberRange | undefined;
	for (const entry of entries) {
		const value = entry.values?.number;
		if (value === undefined) continue;
		if (range) {
			range.min = Math.min(range.min, value);
			range.max = Math.max(range.max, value);
		} else range = { min: value, max: value };
	}
	return range;
}

export function eraIntensity(kind: EraLinkedValue, entry: EraDay, range?: EraNumberRange): number {
	if (kind === 'boolean') return Number(entry.values?.boolean === true);
	if (kind === 'hours') return Math.min((entry.values?.hours ?? 0) / 480, 1);
	const value = entry.values?.number;
	if (kind !== 'number' || value === undefined || !range || range.min === range.max) return 0;
	// Halving the range prevents overflow for finite values of opposite signs.
	const width = range.max - range.min;
	return Number.isFinite(width)
		? (value - range.min) / width
		: (value / 2 - range.min / 2) / (range.max / 2 - range.min / 2);
}

function writeEntry(days: EraDays, date: DateKey, id: string, entry: EraDay) {
	const day = { ...days[date] };
	if (entry.marked || entry.values) day[id] = entry;
	else delete day[id];
	if (Object.keys(day).length) days[date] = day;
	else delete days[date];
}

export function setEraMarks(
	days: EraDays,
	id: string,
	mark: readonly DateKey[],
	unmark: readonly DateKey[]
): EraDays {
	const next = { ...days };
	for (const date of mark) writeEntry(next, date, id, { ...next[date]?.[id], marked: true });
	for (const date of unmark) {
		const values = next[date]?.[id]?.values;
		writeEntry(next, date, id, values ? { values } : {});
	}
	return next;
}

export function setEraValue<K extends EraValueKind>(
	days: EraDays,
	date: DateKey,
	id: string,
	kind: K,
	value: EraValues[K] | null
): EraDays {
	const next = { ...days };
	const marked = days[date]?.[id]?.marked;
	const values = { ...days[date]?.[id]?.values };
	if (value === null) delete values[kind];
	else values[kind] = value;
	writeEntry(next, date, id, {
		...(marked ? { marked } : {}),
		...(Object.keys(values).length > 0 ? { values } : {})
	});
	return next;
}

export function activeSortedEras(eras: readonly Era[]): Era[] {
	return eras
		.filter(({ archived }) => !archived)
		.sort((a, b) => Number(Boolean(b.autoMarkedThrough)) - Number(Boolean(a.autoMarkedThrough)));
}

export function datesToMark(from: DateKey, through: DateKey): DateKey[] | undefined {
	if (!isDateKey(from) || !isDateKey(through) || through < from) return;
	return Array.from({ length: daysBetween(from, through) + 1 }, (_, i) => addDays(from, i));
}
