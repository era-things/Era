import { addDays, asDate, daysBetween, monthDayFormat, weekdayOffset, type DateKey } from './calendar';

export type TimelinePeriod = 'week' | 'day';

export const daysPerPeriod = (period: TimelinePeriod) => (period === 'day' ? 1 : 7);

export function periodStart(day: DateKey, period: TimelinePeriod) {
	return period === 'day' ? day : addDays(day, -weekdayOffset(day));
}

export function timelinePeriods(first: DateKey, last: DateKey, period: TimelinePeriod) {
	const start = periodStart(first, period);
	const stride = daysPerPeriod(period);
	const indexOf = (day: DateKey) => Math.floor(daysBetween(start, day) / stride);
	const dates = Array.from({ length: indexOf(last) + 1 }, (_, index) => addDays(start, index * stride));
	return { dates, indexOf };
}

export function formatTimelinePeriod(date: DateKey, period: TimelinePeriod) {
	return period === 'day'
		? monthDayFormat.format(asDate(date))
		: monthDayFormat.formatRange(asDate(date), asDate(addDays(date, 6)));
}
