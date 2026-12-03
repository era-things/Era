import * as v from 'valibot';
import type { DateKey } from './calendar';
import { omitDayEntry, removeNestedEntry } from './records';
import {
	dateKeySchema,
	nonNegIntSchema,
	plainRecordSchema,
	resourceIdSchema,
	storedTrimmedString
} from './validation';

export const PALETTES = [
	{ id: 'green', name: 'Green', faint: '#e7efe4', medium: '#9abb8b', bright: '#397440' },
	{ id: 'blue', name: 'Blue', faint: '#e5edf6', medium: '#91b5d9', bright: '#326ca8' },
	{ id: 'amber', name: 'Amber', faint: '#f5eddb', medium: '#d7b568', bright: '#936716' },
	{ id: 'rose', name: 'Rose', faint: '#f5e5e8', medium: '#d69aa8', bright: '#a54460' },
	{ id: 'violet', name: 'Violet', faint: '#eee7f5', medium: '#b49bd1', bright: '#7850a3' },
	{ id: 'teal', name: 'Teal', faint: '#e0efed', medium: '#84bdb6', bright: '#287c73' }
] as const;
export type PaletteId = (typeof PALETTES)[number]['id'];
export type CustomColor = `#${string}`;
export type EraColor = PaletteId | CustomColor;
export type Palette = { id: EraColor; name: string; faint: string; medium: string; bright: string };

const HEX_COLOR = /^#[0-9a-f]{6}$/;
export const isHexColor = (value: unknown): value is CustomColor =>
	typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export const paletteIdSchema = v.picklist(
	PALETTES.map((p) => p.id) as [PaletteId, ...PaletteId[]],
	'Unknown color palette.'
);
export const eraColorSchema = v.pipe(
	v.string('Choose a palette or valid #rrggbb hex color.'),
	v.check(
		(value) => PALETTES.some((p) => p.id === value) || HEX_COLOR.test(value),
		'Choose a palette or valid lowercase #rrggbb hex color.'
	)
) as v.GenericSchema<string, EraColor>;
export const measureTypeSchema = v.picklist(['uint', 'boolean'], 'Use uint or boolean.');
export const measureSchema = v.strictObject({
	id: resourceIdSchema,
	name: storedTrimmedString(1, 80, 'Use a name of 1–80 characters.'),
	type: measureTypeSchema,
	palette: paletteIdSchema
});
export type Measure = v.InferOutput<typeof measureSchema>;
export type MeasureValue = number | boolean | null;

export function validMeasureValue(type: Measure['type'], value: unknown): value is MeasureValue {
	return type === 'boolean' ? typeof value === 'boolean' : value === null || v.is(nonNegIntSchema, value);
}

export const measuresStateSchema = v.pipe(
	v.strictObject({
		definitions: v.pipe(
			v.array(measureSchema),
			v.check((defs) => new Set(defs.map((d) => d.id)).size === defs.length)
		),
		days: plainRecordSchema(
			dateKeySchema,
			v.pipe(
				plainRecordSchema(resourceIdSchema, v.union([v.boolean(), v.nullable(nonNegIntSchema)])),
				v.check((day) => Object.keys(day).length > 0)
			)
		)
	}),
	v.check(({ definitions, days }) => {
		const byId = new Map(definitions.map((d) => [d.id, d]));
		return Object.values(days).every((entries) =>
			Object.entries(entries).every(([id, value]) => {
				const def = byId.get(id);
				return def !== undefined && validMeasureValue(def.type, value);
			})
		);
	})
);

export type MeasuresState = {
	definitions: Measure[];
	days: Record<DateKey, Record<string, MeasureValue>>;
};
export const emptyMeasures = (): MeasuresState => ({ definitions: [], days: {} });

function mixWithWhite(hex: string, weight: number): string {
	const value = Number.parseInt(hex.slice(1), 16);
	const r = Math.round(((value >> 16) & 0xff) * weight + 255 * (1 - weight));
	const g = Math.round(((value >> 8) & 0xff) * weight + 255 * (1 - weight));
	const b = Math.round((value & 0xff) * weight + 255 * (1 - weight));
	return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function paletteFor(id: EraColor): Palette {
	const preset = PALETTES.find((p) => p.id === id);
	if (preset) return preset;
	const hex: CustomColor = isHexColor(id) ? (id.toLowerCase() as CustomColor) : PALETTES[0].bright;
	return {
		id: hex,
		name: hex,
		faint: mixWithWhite(hex, 0.14),
		medium: mixWithWhite(hex, 0.54),
		bright: hex
	};
}

export function removeMeasure(state: MeasuresState, id: string): MeasuresState {
	return {
		definitions: state.definitions.filter((m) => m.id !== id),
		days: removeNestedEntry(state.days, id)
	};
}

export function setDayMeasure(
	state: MeasuresState,
	day: DateKey,
	id: string,
	value?: MeasureValue
): MeasuresState {
	const definition = state.definitions.find((measure) => measure.id === id);
	if (
		!definition ||
		!v.is(dateKeySchema, day) ||
		(value !== undefined && !validMeasureValue(definition.type, value))
	)
		return state;
	if (value === undefined) return { ...state, days: omitDayEntry(state.days, day, id) };
	return {
		...state,
		days: { ...state.days, [day]: { ...state.days[day], [id]: value } }
	};
}
