import { addDays, isDateKey, yearOf, type DateKey } from './calendar';
import type { CalendarData } from './data-export';
import type { EraDay, EraNumberRange, eraStats } from './eras';

export type CalendarScope = {
	days: DateKey[];
	timeline?: readonly [DateKey, DateKey];
};

export type EraSummary = {
	count: number;
	latest: DateKey;
	stats: ReturnType<typeof eraStats>;
	numberRange?: EraNumberRange;
};

export type CalendarView = {
	data: CalendarData;
	eraSummaries: Record<string, EraSummary>;
};

export type CalendarSnapshot = CalendarView & { scope: CalendarScope; revision: string | null };

export type EraHistoryRow = { date: DateKey; entry: EraDay; emoji?: string; preview?: string };
export type EraHistoryPage = { rows: EraHistoryRow[]; before?: DateKey };

export function daysAround(day: DateKey, radius: number) {
	return Array.from({ length: radius * 2 + 1 }, (_, i) => addDays(day, i - radius)).filter(isDateKey);
}

export function decadeStart(day: DateKey) {
	return Math.max(1, Math.min(9990, yearOf(day) - 5));
}

export function decadeRange(firstYear: number): [DateKey, DateKey] {
	return [String(firstYear).padStart(4, '0') + '-01-01', String(firstYear + 9).padStart(4, '0') + '-12-31'];
}

export function calendarViewUrl({ days, timeline }: CalendarScope) {
	const query = new URLSearchParams();
	if (days.length) query.set('days', days.join(','));
	if (timeline) query.set('timeline', timeline.join(','));
	return '/api/calendar' + (query.size ? '?' + query : '');
}
