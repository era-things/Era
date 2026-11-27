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

export const paletteIdSchema = v.picklist(
	PALETTES.map((p) => p.id) as [PaletteId, ...PaletteId[]],
	'Unknown color palette.'
);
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
export const paletteFor = (id: PaletteId) => PALETTES.find((p) => p.id === id)!;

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
