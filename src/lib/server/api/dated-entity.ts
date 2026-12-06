import * as v from 'valibot';
import type { DateKey } from '../../calendar';
import { eraColorSchema } from '../../measures';
import { trimmedInputString } from '../../validation';

export const nullablePaletteSchema = v.optional(
	v.nullable(
		v.pipe(
			v.string('Choose a palette or valid #rrggbb hex color.'),
			v.transform((value) => value.trim().toLowerCase()),
			eraColorSchema
		)
	)
);

export function datedEntitySchemas<TExtra extends v.ObjectEntries>(
	nameLimit: number,
	descriptionLimit: number,
	extra: TExtra
) {
	const put = v.strictObject({
		name: trimmedInputString(1, nameLimit, `Use 1–${nameLimit} characters.`),
		description: trimmedInputString(0, descriptionLimit, `Use up to ${descriptionLimit} characters.`),
		archived: v.boolean(),
		palette: nullablePaletteSchema,
		active: v.optional(v.boolean('Use true or false.')),
		...extra
	});
	return { put, patch: v.partial(put) };
}

export function buildDatedEntityCandidate<
	TPrevious extends { palette?: unknown; autoMarkedThrough?: DateKey }
>({
	id,
	previous,
	archived,
	autoMarkedThrough,
	palette,
	fields,
	clearable
}: {
	id: string;
	previous: TPrevious | undefined;
	archived: boolean;
	autoMarkedThrough: DateKey | undefined;
	palette: string | null | undefined;
	fields: Record<string, unknown>;
	clearable?: Record<string, unknown>;
}) {
	const nextPalette = palette === undefined ? previous?.palette : (palette ?? undefined);
	const candidate: Record<string, unknown> = {
		...previous,
		...fields,
		id,
		archived
	};
	if (nextPalette === undefined) delete candidate.palette;
	else candidate.palette = nextPalette;

	if (autoMarkedThrough === undefined) delete candidate.autoMarkedThrough;
	else candidate.autoMarkedThrough = autoMarkedThrough;

	if (clearable) {
		for (const [key, value] of Object.entries(clearable)) {
			if (value === null) delete candidate[key];
			else if (value !== undefined) candidate[key] = value;
		}
	}
	return candidate;
}
