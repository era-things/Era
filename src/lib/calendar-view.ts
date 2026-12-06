import { addDays, isDateKey, yearOf, type DateKey } from './calendar';
import type { CalendarData } from './data-export';
import type { EraDay, eraStats } from './eras';
import type { EraWidgetSourceId } from './era-widget-values';
import type { EraIcon } from './era-icons';

export type CalendarScope = {
	days: DateKey[];
	timeline?: readonly [DateKey, DateKey];
};

export type EraSummary = {
	count: number;
	earliest: DateKey;
	latest: DateKey;
	stats: ReturnType<typeof eraStats>;
};

export type LocationSummary = {
	count: number;
	earliest: DateKey;
	latest: DateKey;
};

export type CalendarView = {
	data: CalendarData;
	eraSummaries: Record<string, EraSummary>;
	locationSummaries: Record<string, LocationSummary>;
};

export type CalendarUpdate = { base?: CalendarView; days: CalendarData };
export type CalendarSnapshot = Required<CalendarUpdate> & {
	scope: CalendarScope;
	revision: string;
	baseRevision: string;
};

export function calendarScopeTag(revision: string, { days, timeline }: CalendarScope) {
	return `${revision.slice(0, -1)}:${days.join(',')}:${timeline?.join(',') ?? ''}"`;
}

function joinDays<T>(
	base: Record<DateKey, T>,
	days: Record<DateKey, T>,
	merge?: (a: T, b: T) => T
) {
	let result = base;
	for (const [date, value] of Object.entries(days)) {
		const existing = base[date];
		const next = existing === undefined ? value : merge ? merge(existing, value) : existing;
		if (next === existing) continue;
		if (result === base) result = { ...base };
		result[date] = next;
	}
	return result;
}

export function joinCalendarData(base: CalendarData, days: CalendarData): CalendarData {
	return {
		...days,
		timelineColor: base.timelineColor,
		backdropColorVariation: base.backdropColorVariation,
		backdropColorMode: base.backdropColorMode,
		backdropColorPeriod: base.backdropColorPeriod,
		backdropColorEffect: base.backdropColorEffect,
		eras: base.eras,
		locations: base.locations,
		reminders: base.reminders,
		layout: base.layout,
		measures: {
			definitions: base.measures.definitions,
			days: joinDays(base.measures.days, days.measures.days)
		},
		eraDays: joinDays(base.eraDays, days.eraDays),
		locationDays: joinDays(base.locationDays, days.locationDays),
		dayIcons: joinDays(base.dayIcons, days.dayIcons),
		counters: joinDays(base.counters, days.counters),
		githubActivity: joinDays(days.githubActivity, base.githubActivity),
		nutrition: joinDays(base.nutrition, days.nutrition),
		sleep: joinDays(base.sleep, days.sleep),
		time: joinDays(base.time, days.time),
		automated: joinDays(base.automated, days.automated, (hours, all) =>
			Object.keys(hours).length === Object.keys(all).length ? hours : all
		)
	};
}

export type EraHistoryRow = {
	date: DateKey;
	entry: EraDay;
	icon?: EraIcon;
	preview?: string;
	widgetValue?: number;
	widgetValueInterpolated?: true;
};
export type EraHistory = { rows: EraHistoryRow[]; widgetSource?: EraWidgetSourceId };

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
