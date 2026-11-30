import * as v from 'valibot';
import type { DateKey } from './calendar';
import { dayRecordSchema, wholeRangeSchema } from './validation';

const wrap = (minutes: number) => ((minutes % 1440) + 1440) % 1440;
const sleepClockSchema = wholeRangeSchema(1439, 'Use whole minutes from 0 through 1439, or null.');

export const sleepMetricsSchema = v.strictObject({
	asleepMinutes: wholeRangeSchema(1440),
	awakeMinutes: wholeRangeSchema(1440),
	score: wholeRangeSchema(100)
});

export const sleepSchema = v.pipe(
	v.strictObject({
		start: v.nullable(sleepClockSchema),
		end: v.nullable(sleepClockSchema),
		duration: v.nullable(sleepClockSchema),
		metrics: v.exactOptional(sleepMetricsSchema)
	}),
	v.check(({ start, end, duration }) => {
		const known = [start, end, duration].filter((x) => x !== null).length;
		return known < 2 || (known === 3 && wrap((end as number) - (start as number)) === duration);
	}, 'The supplied sleep times and duration are inconsistent.')
);

export const sleepDaysSchema = dayRecordSchema(sleepSchema);

export type SleepMetrics = v.InferOutput<typeof sleepMetricsSchema>;
export type Sleep = v.InferOutput<typeof sleepSchema>;
export type SleepDays = Record<DateKey, Sleep>;
type SleepField = 'start' | 'end' | 'duration';

export const emptySleep = (): Sleep => ({ start: null, end: null, duration: 450 });
export const validSleep = (value: unknown): value is Sleep => v.is(sleepSchema, value);

export function inferSleepField(sleep: Sleep, field: SleepField): Sleep {
	const { start, end, duration } = sleep;
	if (field === 'duration' && start !== null && end !== null)
		return { ...sleep, duration: wrap(end - start) };
	if (field === 'end' && start !== null && duration !== null)
		return { ...sleep, end: wrap(start + duration) };
	if (field === 'start' && end !== null && duration !== null)
		return { ...sleep, start: wrap(end - duration) };
	return sleep;
}

export function changeSleep(sleep: Sleep, field: SleepField, value: number | null): Sleep {
	if (value !== null && !v.is(sleepClockSchema, value)) return sleep;
	const next = { ...sleep, [field]: value };
	if (value === null) return { ...next, [field === 'duration' ? 'end' : 'duration']: null };
	if (field === 'duration') return inferSleepField(next, next.start === null ? 'start' : 'end');
	if (next.start !== null && next.end !== null) return inferSleepField(next, 'duration');
	return inferSleepField(next, field === 'start' ? 'end' : 'start');
}

export function formatSleepTime(minutes: number | null): string {
	return minutes === null
		? ''
		: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function parseSleepTime(value: string): number | null {
	const match = /^(\d{1,2}):?([0-5]\d)$/.exec(value.trim());
	return match && Number(match[1]) < 24 ? Number(match[1]) * 60 + Number(match[2]) : null;
}
