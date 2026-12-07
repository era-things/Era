import * as v from 'valibot';
import { addDays, daysBetween, isDateKey, type DateKey } from './calendar';
import { durationSchema, formatDuration } from './duration';
import { eraIconSchema } from './era-icons';
import { ERA_WIDGET_SOURCE_IDS, eraWidgetSourceFor } from './era-widget-values';
import { eraColorSchema, paletteFor } from './measures';
import {
	dateKeySchema,
	plainRecordSchema,
	resourceIdSchema,
	storedTrimmedString
} from './validation';

export const ERA_OWN_VALUES = {
	boolean: 'Boolean',
	number: 'Number',
	hours: 'Hours'
} as const;
export type EraValues = Required<v.InferOutput<typeof eraValuesSchema>>;
export type EraValueKind = keyof EraValues;
export const ERA_NAME_LIMIT = 80;
export const ERA_DESCRIPTION_LIMIT = 4000;
export const ERA_FIELDS = ['name', 'description', 'archived', 'palette', 'icon', 'linkedValue'] as const;

export const eraSchema = v.pipe(
	v.strictObject({
		id: resourceIdSchema,
		name: storedTrimmedString(1, ERA_NAME_LIMIT),
		description: storedTrimmedString(0, ERA_DESCRIPTION_LIMIT),
		archived: v.boolean(),
		linkedValue: v.picklist(['none', 'boolean', 'number', 'hours', ...ERA_WIDGET_SOURCE_IDS]),
		palette: v.exactOptional(eraColorSchema),
		icon: v.exactOptional(eraIconSchema),
		autoMarkedThrough: v.exactOptional(dateKeySchema)
	}),
	v.check((era) => !era.archived || era.autoMarkedThrough === undefined)
);
export type Era = v.InferOutput<typeof eraSchema>;
export type EraLinkedValue = Era['linkedValue'];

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

export function isEraValueKind(kind: unknown): kind is EraValueKind {
	return typeof kind === 'string' && Object.hasOwn(eraValuesSchema.entries, kind);
}
export function isEraValue<K extends EraValueKind>(kind: K, value: unknown): value is EraValues[K] {
	return v.is(eraValuesSchema.entries[kind].wrapped, value);
}

export function eraValueLabel(kind: EraLinkedValue, entry: EraDay): string {
	if (!isEraValueKind(kind)) return '';
	const value = entry.values?.[kind];
	if (value === undefined) return '';
	if (typeof value === 'boolean') return value ? 'On' : 'Off';
	return kind === 'hours' ? formatDuration(value) : String(value);
}

const cellNumberFormat = new Intl.NumberFormat('en-US', {
	maximumFractionDigits: 1,
	useGrouping: false
});
const sumNumberFormat = new Intl.NumberFormat('en-US', {
	maximumFractionDigits: 1
});
const compactCellNumberFormat = new Intl.NumberFormat('en-US', {
	notation: 'compact',
	maximumFractionDigits: 1
});

function formatOneDecimal(value: number, formatter: Intl.NumberFormat): string {
	if (!Number.isFinite(value)) return '';
	const rounded = Math.round(value * 10) / 10;
	return formatter.format(rounded === 0 ? 0 : rounded);
}

function formatCellNumber(value: number): string {
	if (!Number.isFinite(value)) return '';
	if (Math.abs(value) >= 1000) return compactCellNumberFormat.format(value);
	return formatOneDecimal(value, cellNumberFormat);
}

/** Format a linked era or widget value for display inside a compact history grid cell. */
export function formatEraCellValue(
	kind: EraLinkedValue,
	value: number | boolean | undefined
): string {
	if (kind === 'none' || value === undefined) return '';
	if (typeof value === 'boolean') return value ? 'On' : 'Off';
	const displayValue =
		kind === 'hours' || eraWidgetSourceFor(kind)?.unit === 'min' ? value / 60 : value;
	return formatCellNumber(displayValue);
}

/** Summarize all logged linked values for one month in the era history grid. */
export function formatEraMonthSum(
	kind: EraLinkedValue,
	values: Iterable<number | boolean | undefined>
): string {
	if (kind === 'none') return '';
	if (kind === 'boolean') {
		let on = 0;
		let count = 0;
		for (const value of values) {
			if (typeof value !== 'boolean') continue;
			count++;
			if (value) on++;
		}
		return count ? `${on} / ${count}` : '';
	}
	const source = eraWidgetSourceFor(kind);
	if (source?.interpolatedCounter) {
		let min = Infinity;
		let max = -Infinity;
		for (const value of values) {
			if (typeof value !== 'number' || !Number.isFinite(value)) continue;
			min = Math.min(min, value);
			max = Math.max(max, value);
		}
		if (min > max) return '';
		const formatted = formatOneDecimal(max - min, sumNumberFormat);
		return source.unit ? `Δ ${formatted} ${source.unit}` : `Δ ${formatted}`;
	}
	let total = 0;
	let count = 0;
	for (const value of values) {
		if (typeof value !== 'number' || !Number.isFinite(value)) continue;
		total += value;
		count++;
	}
	if (!count) return '';
	if (kind === 'hours' || source?.unit === 'min') {
		const hours = total / 60;
		const rounded = Math.round(hours * 10) / 10;
		const formatted = sumNumberFormat.format(rounded === 0 ? 0 : rounded);
		return `${formatted} ${Math.abs(rounded) === 1 ? 'hour' : 'hours'}`;
	}
	const formatted = formatOneDecimal(total, sumNumberFormat);
	if (!source?.unit) return formatted;
	if (source.unit === 'commits') {
		const rounded = Math.round(total * 10) / 10;
		return `${formatted} ${Math.abs(rounded) === 1 ? 'commit' : 'commits'}`;
	}
	return `${formatted} ${source.unit}`;
}

export type EraStats =
	| { kind: 'boolean'; on: number; count: number }
	| {
			kind: 'hours' | 'number';
			total: number;
			average: number;
			min: number;
			max: number;
			count: number;
			unit?: string;
			omitTotal?: boolean;
			omitAverage?: boolean;
			omitMinMax?: boolean;
			showDelta?: boolean;
	  };

function numericEraStats(
	kind: 'hours' | 'number',
	values: readonly number[],
	options?: {
		unit?: string;
		omitTotal?: boolean;
		omitAverage?: boolean;
		omitMinMax?: boolean;
		showDelta?: boolean;
	}
): EraStats | undefined {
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
	return { kind, total, average, min, max, count: values.length, ...options };
}

export function eraStats(kind: EraLinkedValue, entries: Iterable<EraDay>): EraStats | undefined {
	if (!isEraValueKind(kind)) return;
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
	return numericEraStats(kind, values);
}

/** Compute overall stats from widget history readings for a widget-linked era. */
export function eraWidgetStats(
	kind: EraLinkedValue,
	rows: Iterable<{ widgetValue?: number; widgetValueInterpolated?: true }>
): EraStats | undefined {
	const source = eraWidgetSourceFor(kind);
	if (!source) return;
	const values: number[] = [];
	for (const row of rows) {
		if (row.widgetValue !== undefined && !row.widgetValueInterpolated) {
			values.push(row.widgetValue);
		}
	}
	const statsKind = source.unit === 'min' ? 'hours' : 'number';
	const isContinuous = Boolean(source.interpolatedCounter);
	return numericEraStats(statsKind, values, {
		unit: statsKind === 'number' && source.unit ? source.unit : undefined,
		omitTotal: isContinuous,
		omitAverage: isContinuous,
		omitMinMax: source.id === 'github-commits',
		showDelta: isContinuous
	});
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
