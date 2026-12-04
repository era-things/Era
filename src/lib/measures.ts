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
	{ id: 'teal', name: 'Teal', faint: '#e0efed', medium: '#84bdb6', bright: '#287c73' },
	{ id: 'coral', name: 'Coral', faint: '#f6e7e3', medium: '#dba193', bright: '#a95443' },
	{ id: 'indigo', name: 'Indigo', faint: '#e7eaf6', medium: '#99a6d9', bright: '#43559e' },
	{ id: 'slate', name: 'Slate', faint: '#e8eceb', medium: '#9dafb0', bright: '#4f6568' }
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

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
	r /= 255;
	g /= 255;
	b /= 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, l];
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let h = 0;
	if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
	else if (max === g) h = ((b - r) / d + 2) / 6;
	else h = ((r - g) / d + 4) / 6;
	return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): CustomColor {
	const hue = (p: number, q: number, t: number) => {
		if (t < 0) t += 1;
		if (t > 1) t -= 1;
		if (t < 1 / 6) return p + (q - p) * 6 * t;
		if (t < 1 / 2) return q;
		if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
		return p;
	};
	let r: number, g: number, b: number;
	if (s === 0) {
		r = g = b = l;
	} else {
		const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
		const p = 2 * l - q;
		r = hue(p, q, h + 1 / 3);
		g = hue(p, q, h);
		b = hue(p, q, h - 1 / 3);
	}
	const byte = (n: number) => Math.round(n * 255);
	return `#${((1 << 24) | (byte(r) << 16) | (byte(g) << 8) | byte(b)).toString(16).slice(1)}`;
}

export function paletteFor(id: EraColor): Palette {
	const preset = PALETTES.find((p) => p.id === id);
	if (preset) return preset;
	const hex: CustomColor = isHexColor(id) ? (id.toLowerCase() as CustomColor) : PALETTES[0].bright;
	const value = Number.parseInt(hex.slice(1), 16);
	const [h, s, l] = rgbToHsl((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
	// Compress custom saturation and lightness into the curated palette range so arbitrary picks harmonize.
	const softSat = Math.min(s, 0.44);
	const accentSat = Math.min(s, 0.54);
	return {
		id: hex,
		name: hex,
		faint: hslToHex(h, Math.min(s, 0.46), 0.93),
		medium: hslToHex(h, softSat, 0.7),
		bright: hslToHex(h, accentSat, Math.max(0.32, Math.min(0.46, l)))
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
