import * as v from 'valibot';
import { daysBetween, isDateKey, type DateKey } from './calendar';
import { eraColorSchema, paletteFor, type Palette } from './measures';
import { dateKeySchema, plainRecordSchema, resourceIdSchema, storedTrimmedString } from './validation';

export const LOCATION_NAME_LIMIT = 80;
export const LOCATION_DESCRIPTION_LIMIT = 4000;
export const LOCATION_FIELDS = ['name', 'description', 'archived', 'palette'] as const;

export const locationSchema = v.pipe(
	v.strictObject({
		id: resourceIdSchema,
		name: storedTrimmedString(1, LOCATION_NAME_LIMIT),
		description: storedTrimmedString(0, LOCATION_DESCRIPTION_LIMIT),
		archived: v.boolean(),
		palette: v.exactOptional(eraColorSchema),
		autoMarkedThrough: v.exactOptional(dateKeySchema)
	}),
	v.check((location) => !location.archived || location.autoMarkedThrough === undefined)
);
export type Location = v.InferOutput<typeof locationSchema>;

export const locationsSchema = v.pipe(
	v.array(locationSchema),
	v.check((locations) => new Set(locations.map((item) => item.id)).size === locations.length),
	v.check(
		(locations) => locations.filter((item) => item.autoMarkedThrough !== undefined).length <= 1,
		'Only one location can be active at a time.'
	)
);

export const locationDaysSchema = plainRecordSchema(dateKeySchema, resourceIdSchema);
export type LocationDays = Record<DateKey, string>;

export const locationPalette = (location: Pick<Location, 'palette'>): Palette =>
	paletteFor(location.palette ?? 'teal');

export const activeSortedLocations = (locations: readonly Location[]) => [
	...locations.filter(({ archived, autoMarkedThrough }) => !archived && autoMarkedThrough !== undefined),
	...locations.filter(({ archived, autoMarkedThrough }) => !archived && autoMarkedThrough === undefined)
];

export function setLocationDays(
	days: LocationDays,
	id: string | null,
	dates: readonly DateKey[]
): LocationDays {
	let next: LocationDays | undefined;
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

export function removeLocationFromDays(days: LocationDays, id: string): LocationDays {
	let next: LocationDays | undefined;
	for (const [date, entryId] of Object.entries(days)) {
		if (entryId === id) {
			next ??= { ...days };
			delete next[date];
		}
	}
	return next ?? days;
}

export function clearActiveLocation(locations: readonly Location[], keepId?: string): Location[] {
	let changed = false;
	const next = locations.map((location) => {
		if (location.autoMarkedThrough === undefined || location.id === keepId) return location;
		changed = true;
		const copy = { ...location };
		delete copy.autoMarkedThrough;
		return copy;
	});
	return changed ? next : [...locations];
}

export type LocationStay = {
	start: DateKey;
	end: DateKey;
	days: number;
};

export function locationStays(days: LocationDays, id: string): LocationStay[] {
	const matching = Object.entries(days)
		.filter(([, entryId]) => entryId === id)
		.map(([date]) => date)
		.sort();
	if (!matching.length) return [];
	const stays: LocationStay[] = [];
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
