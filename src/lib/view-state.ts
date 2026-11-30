import * as v from 'valibot';
import { yearOf, type DateKey } from './calendar';
import { dateKeySchema } from './validation';

export const VIEW_STORAGE_KEY = 'era:timeline-view:v4';
export type ViewMode = 'horizontal' | 'vertical';
export const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200] as const;
export type ZoomLevel = (typeof ZOOM_LEVELS)[number];

export interface TimelinePosition {
	day: DateKey;
	x: number;
	y: number;
}

const finiteNumber = v.pipe(v.number(), v.finite());

const savedViewSchema = v.pipe(
	v.strictObject({
		version: v.literal(4),
		mode: v.picklist(['horizontal', 'vertical']),
		zoom: v.picklist(ZOOM_LEVELS as unknown as [ZoomLevel, ...ZoomLevel[]]),
		firstYear: v.pipe(v.number(), v.integer(), v.minValue(1901), v.maxValue(2091)),
		selected: dateKeySchema,
		position: v.strictObject({
			day: dateKeySchema,
			x: finiteNumber,
			y: finiteNumber
		})
	}),
	v.check(({ firstYear, selected, position }) => {
		const inRange = (day: DateKey) => yearOf(day) >= firstYear && yearOf(day) <= firstYear + 9;
		return inRange(selected) && inRange(position.day);
	})
);

export type SavedView = v.InferOutput<typeof savedViewSchema>;

/** Ignore obsolete or corrupt browser state instead of breaking the overview. */
export function parseSavedView(raw: string | null): SavedView | null {
	if (!raw) return null;
	try {
		const result = v.safeParse(savedViewSchema, JSON.parse(raw));
		return result.success ? result.output : null;
	} catch {
		return null;
	}
}
