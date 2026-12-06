import * as v from 'valibot';
import { daysBetween, isDateKey, type DateKey } from './calendar';
import { eraColorSchema, paletteFor, type Palette } from './measures';
import { dateKeySchema, plainRecordSchema, resourceIdSchema, storedTrimmedString } from './validation';

export const BACKDROP_NAME_LIMIT = 80;
export const BACKDROP_DESCRIPTION_LIMIT = 4000;
export const BACKDROP_FIELDS = ['name', 'description', 'archived', 'palette'] as const;

export const backdropSchema = v.pipe(
	v.strictObject({
		id: resourceIdSchema,
		name: storedTrimmedString(1, BACKDROP_NAME_LIMIT),
		description: storedTrimmedString(0, BACKDROP_DESCRIPTION_LIMIT),
		archived: v.boolean(),
		palette: v.exactOptional(eraColorSchema),
		autoMarkedThrough: v.exactOptional(dateKeySchema)
	}),
	v.check((backdrop) => !backdrop.archived || backdrop.autoMarkedThrough === undefined)
);
export type Backdrop = v.InferOutput<typeof backdropSchema>;

export const backdropsSchema = v.pipe(
	v.array(backdropSchema),
	v.check((backdrops) => new Set(backdrops.map((item) => item.id)).size === backdrops.length),
	v.check(
		(backdrops) => backdrops.filter((item) => item.autoMarkedThrough !== undefined).length <= 1,
		'Only one backdrop can be active at a time.'
	)
);

export const backdropDaysSchema = plainRecordSchema(dateKeySchema, resourceIdSchema);
export type BackdropDays = Record<DateKey, string>;

export const backdropPalette = (backdrop: Pick<Backdrop, 'palette'>): Palette =>
	paletteFor(backdrop.palette ?? 'teal');

export const activeSortedBackdrops = (backdrops: readonly Backdrop[]) => [
	...backdrops.filter(({ archived, autoMarkedThrough }) => !archived && autoMarkedThrough !== undefined),
	...backdrops.filter(({ archived, autoMarkedThrough }) => !archived && autoMarkedThrough === undefined)
];

export function setBackdropDays(
	days: BackdropDays,
	id: string | null,
	dates: readonly DateKey[]
): BackdropDays {
	let next: BackdropDays | undefined;
	for (const date of dates) {
		if (!isDateKey(date)) continue;
		const current = (next ?? days)[date];
		if (id === null) {
			if (current !== undefined) {
				next ??= { ...days };
				delete next[date];
			}
		} else if (current !== id) {
			next ??= { ...days };
			next[date] = id;
		}
	}
	return next ?? days;
}

export function removeBackdropFromDays(days: BackdropDays, id: string): BackdropDays {
	let next: BackdropDays | undefined;
	for (const [date, entryId] of Object.entries(days)) {
		if (entryId === id) {
			next ??= { ...days };
			delete next[date];
		}
	}
	return next ?? days;
}

export function clearActiveBackdrop(backdrops: readonly Backdrop[], keepId?: string): Backdrop[] {
	let changed = false;
	const next = backdrops.map((backdrop) => {
		if (backdrop.autoMarkedThrough === undefined || backdrop.id === keepId) return backdrop;
		changed = true;
		const copy = { ...backdrop };
		delete copy.autoMarkedThrough;
		return copy;
	});
	return changed ? next : [...backdrops];
}

export type BackdropStay = {
	start: DateKey;
	end: DateKey;
	days: number;
};

export function backdropStays(days: BackdropDays, id: string): BackdropStay[] {
	const matching = Object.entries(days)
		.filter(([, entryId]) => entryId === id)
		.map(([date]) => date)
		.sort();
	if (!matching.length) return [];
	const stays: BackdropStay[] = [];
	let start = matching[0];
	let end = matching[0];
	for (let i = 1; i < matching.length; i++) {
		const date = matching[i];
		if (daysBetween(end, date) === 1) {
			end = date;
		} else {
			stays.push({ start, end, days: daysBetween(start, end) + 1 });
			start = end = date;
		}
	}
	stays.push({ start, end, days: daysBetween(start, end) + 1 });
	return stays.toReversed();
}
