import * as v from 'valibot';
import { wholeRangeSchema } from './validation';

export type DurationUnit = 'hours' | 'minutes';
export const durationSchema = wholeRangeSchema(1440);
export const validTime = (value: unknown): value is number => v.is(durationSchema, value);

function parts(duration: number) {
	return { hours: Math.floor(duration / 60), minutes: duration % 60 };
}

export function changeDurationPart(
	duration: number | null,
	unit: DurationUnit,
	value: number | null
) {
	if (value === null) return null;
	const next = parts(duration ?? 0);
	next[unit] = value;
	return next.hours * 60 + next.minutes;
}

export function formatDurationPart(duration: number | null, unit: DurationUnit): string {
	if (duration === null) return '';
	return String(parts(duration)[unit]).padStart(unit === 'minutes' ? 2 : 1, '0');
}

export function formatDuration(minutes: number): string {
	return formatDurationPart(minutes, 'hours') + 'h ' + formatDurationPart(minutes, 'minutes') + 'm';
}

export function formatCompactDuration(minutes: number): string {
	const { hours, minutes: remainder } = parts(minutes);
	if (hours === 0) return `${remainder}m`;
	return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}
