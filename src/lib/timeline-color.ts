import * as v from 'valibot';

export const DEFAULT_TIMELINE_COLOR = '#8b9390';

export const timelineColorSchema = v.pipe(
	v.string('Use a six-digit hex color.'),
	v.regex(/^#[0-9a-f]{6}$/, 'Use a six-digit hex color.')
);

export const isTimelineColor = (value: unknown): value is string => v.is(timelineColorSchema, value);
