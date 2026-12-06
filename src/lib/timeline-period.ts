import { addDays, asDate, daysBetween, monthDayFormat, weekdayOffset, type DateKey } from './calendar';

export type TimelinePeriod = 'week' | 'day';

export const daysPerPeriod = (period: TimelinePeriod) => (period === 'day' ? 1 : 7);

export function periodStart(day: DateKey, period: TimelinePeriod) {
	return period === 'day' ? day : addDays(day, -weekdayOffset(day));
}

export function timelinePeriods(
	first: DateKey,
	last: DateKey,
	period: TimelinePeriod,
	existingDays?: readonly DateKey[]
) {
	const start = periodStart(first, period);
	const stride = daysPerPeriod(period);
	const indexOf = (day: DateKey) => Math.floor(daysBetween(start, day) / stride);
	if (period === 'day' && existingDays && existingDays[0] === first && existingDays.at(-1) === last) {
		return { dates: existingDays as DateKey[], indexOf };
	}
	const count = indexOf(last) + 1;
	const dates: DateKey[] = new Array(count);
	const cursor = asDate(start);
	for (let index = 0; index < count; index++) {
		dates[index] = cursor.toISOString().slice(0, 10);
		cursor.setUTCDate(cursor.getUTCDate() + stride);
	}
	return { dates, indexOf };
}

export function formatTimelinePeriod(date: DateKey, period: TimelinePeriod) {
	return period === 'day'
		? monthDayFormat.format(asDate(date))
		: monthDayFormat.formatRange(asDate(date), asDate(addDays(date, 6)));
}
