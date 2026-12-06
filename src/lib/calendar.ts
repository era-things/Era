/** Calendar dates are ISO date-only strings. UTC arithmetic avoids DST-sized days. */
export type DateKey = string;

export interface CalendarDay {
	key: DateKey;
	dayOfYear: number;
}

const DAY_MS = 86_400_000;

function utcMs(key: DateKey): number {
	const year = Number(key.slice(0, 4));
	if (year >= 100) return Date.UTC(year, Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
	return asDate(key).getTime();
}

export const utcDateFormat = (options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });

const fullDate = utcDateFormat({
	weekday: 'long',
	year: 'numeric',
	month: 'long',
	day: 'numeric'
});
export const monthYearFormat = utcDateFormat({ month: 'long', year: 'numeric' });
export const shortMonthFormat = utcDateFormat({ month: 'short' });
export const monthDayFormat = utcDateFormat({ month: 'short', day: 'numeric' });
export const shortDateFormat = utcDateFormat({ month: 'short', day: 'numeric', year: 'numeric' });
export const weekdayDateFormat = utcDateFormat({
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	year: 'numeric'
});

export const DEFAULT_ERA_TIME_ZONE = 'Europe/Moscow';
const DAY_START_HOUR = 4;

export function eraToday(now = new Date(), timeZone = DEFAULT_ERA_TIME_ZONE): DateKey {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)!.value;
	const date = `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
	return Number(part('hour')) < DAY_START_HOUR ? addDays(date, -1) : date;
}

export function asDate(key: DateKey): Date {
	return new Date(`${key}T00:00:00Z`);
}

export function isDateKey(value: unknown): value is DateKey {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01')
		return false;
	const date = asDate(value);
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function yearOf(key: DateKey): number {
	return Number(key.slice(0, 4));
}

const fromMsCache = new Map<DateKey, number>();

export function daysBetween(from: DateKey, to: DateKey): number {
	let fromMs = fromMsCache.get(from);
	if (fromMs === undefined) {
		if (fromMsCache.size >= 256) fromMsCache.clear();
		fromMs = utcMs(from);
		fromMsCache.set(from, fromMs);
	}
	return Math.round((utcMs(to) - fromMs) / DAY_MS);
}

export function addDays(key: DateKey, amount: number): DateKey {
	const date = asDate(key);
	date.setUTCDate(date.getUTCDate() + amount);
	return date.toISOString().slice(0, 10);
}

export function daysInYear(year: number): CalendarDay[] {
	const prefix = String(year).padStart(4, '0');
	const first = prefix + '-01-01';
	const count = daysBetween(first, prefix + '-12-31') + 1;
	return Array.from({ length: count }, (_, index) => ({
		key: addDays(first, index),
		dayOfYear: index + 1
	}));
}

/** Monday = 0; used to align each year to seven-day columns. */
export function weekdayOffset(key: DateKey): number {
	return (asDate(key).getUTCDay() + 6) % 7;
}

export function daysInRange(firstYear: number, lastYear: number): CalendarDay[] {
	return Array.from({ length: lastYear - firstYear + 1 }, (_, index) =>
		daysInYear(firstYear + index)
	).flat();
}

const formattedDates = new Map<DateKey, string>();

export function formatDate(key: DateKey): string {
	let label = formattedDates.get(key);
	if (label !== undefined) return label;
	if (formattedDates.size >= 10_000) formattedDates.clear();
	label = fullDate.format(asDate(key));
	formattedDates.set(key, label);
	return label;
}

let relativeDayToday: DateKey | undefined;
const relativeDayCache = new Map<DateKey, string>();

export function relativeDay(key: DateKey, today: DateKey): string {
	if (relativeDayToday !== today) {
		relativeDayToday = today;
		relativeDayCache.clear();
	}
	const cached = relativeDayCache.get(key);
	if (cached !== undefined) return cached;
	if (relativeDayCache.size >= 10_000) relativeDayCache.clear();

	const distance = daysBetween(today, key);
	let label: string;
	if (distance === 0) label = 'Today';
	else if (distance === -1) label = 'Yesterday';
	else if (distance === 1) label = 'Tomorrow';
	else {
		const abs = Math.abs(distance);
		const count =
			abs < 1000
				? String(abs)
				: abs < 1_000_000
					? `${Math.floor(abs / 1000)},${String(abs % 1000).padStart(3, '0')}`
					: abs.toLocaleString('en-US');
		label = distance < 0 ? `${count} days ago` : `In ${count} days`;
	}
	relativeDayCache.set(key, label);
	return label;
}

export function shiftDecadeDate(selected: DateKey, direction: number): DateKey {
	const nextYear = yearOf(selected) + direction * 10;
	const prefix = String(nextYear).padStart(4, '0');
	const candidate = prefix + selected.slice(4);
	return new Date(candidate + 'T00:00:00Z').toISOString().slice(0, 10) === candidate
		? candidate
		: prefix + '-02-28';
}

export function watchEraToday(timeZone: string, onUpdate: (today: DateKey) => void): () => void {
	const minuteMs = 60_000;
	let timer: number | undefined;
	const refresh = () => {
		const now = new Date();
		onUpdate(eraToday(now, timeZone));
		window.clearTimeout(timer);
		timer = window.setTimeout(refresh, minuteMs - (now.getTime() % minuteMs));
	};
	refresh();
	window.addEventListener('focus', refresh);
	document.addEventListener('visibilitychange', refresh);
	return () => {
		window.clearTimeout(timer);
		window.removeEventListener('focus', refresh);
		document.removeEventListener('visibilitychange', refresh);
	};
}
