import { asDate, daysBetween, shortMonthFormat, weekdayOffset, yearOf, type DateKey } from './calendar';
import { decadeRange } from './calendar-view';
import { daysPerPeriod, type TimelinePeriod } from './timeline-period';

export const TIMELINE_CELL_SIZE = 24;
export const TIMELINE_GAP = 5;
export const TIMELINE_GUTTER = 24;
const VERTICAL_OVERSCAN_PX = 240;
const HORIZONTAL_OVERSCAN_PX = 600;

export type TimelineWindow = {
	firstGroup: number;
	lastGroup: number;
	start: number;
	end: number;
};

const timelineRangeCache = new Map<
	number,
	{ first: DateKey; last: DateKey; count: number; days: DateKey[] }
>();

export function timelineRange(firstYear: number) {
	const cached = timelineRangeCache.get(firstYear);
	if (cached) return cached;
	const [first, last] = decadeRange(firstYear);
	const count = daysBetween(first, last) + 1;
	const days: DateKey[] = new Array(count);
	const cursor = asDate(first);
	for (let i = 0; i < count; i++) {
		days[i] = cursor.toISOString().slice(0, 10);
		cursor.setUTCDate(cursor.getUTCDate() + 1);
	}
	const range = { first, last, count, days };
	if (timelineRangeCache.size >= 32) timelineRangeCache.clear();
	timelineRangeCache.set(firstYear, range);
	return range;
}

export type TimelineRange = ReturnType<typeof timelineRange>;

export function limitTimelineRange(range: TimelineRange, limit: number, selected: DateKey, today: DateKey): TimelineRange {
	const { first, count, days } = range;
	if (limit >= count) return range;
	const center = Math.floor(limit / 2);
	const selectedIndex = daysBetween(first, selected);
	const startNear = (index: number) => Math.max(0, Math.min(index - center, count - limit));
	const recentStart = startNear(daysBetween(first, today));
	const start = selectedIndex >= recentStart && selectedIndex < recentStart + limit
		? recentStart
		: startNear(selectedIndex);
	return {
		first: days[start],
		last: days[start + limit - 1],
		count: limit,
		days: days.slice(start, start + limit)
	};
}

export function timelineLayout(
	range: TimelineRange,
	horizontal: boolean,
	cell: number,
	columns: number,
	period: TimelinePeriod = 'week'
) {
	const { first, last, count, days } = range;
	const padding = horizontal && period === 'week' ? weekdayOffset(first) : 0;
	const stride = horizontal ? daysPerPeriod(period) : columns;
	const groups = Math.ceil((padding + count) / stride);
	const pitch = cell + TIMELINE_GAP;
	const overscan = Math.max(
		horizontal ? 6 : 4,
		Math.ceil((horizontal ? HORIZONTAL_OVERSCAN_PX : VERTICAL_OVERSCAN_PX) / pitch)
	);
	const margin = Math.ceil(overscan * (horizontal ? 0.7 : 0.65));
	const rows = horizontal ? stride : groups;
	const cols = horizontal ? groups : stride;
	const indexOf = (day: DateKey) => daysBetween(first, day);
	const dayAt = (index: number) => days[index];
	const indexAt = (column: number, row: number) =>
		Math.max(0, Math.min(count - 1, (horizontal ? column * stride + row : row * stride + column) - padding));

	function cellAt(index: number) {
		const slot = index + padding;
		const group = Math.floor(slot / stride);
		const offset = slot % stride;
		return horizontal ? { column: group, row: offset } : { column: offset, row: group };
	}

	function window(
		offset: number,
		size: number,
		current?: TimelineWindow,
		extraBefore = 0,
		extraAfter = 0
	): TimelineWindow {
		const visFirst = Math.max(0, Math.floor(offset / pitch));
		const visLast = Math.min(groups, Math.ceil((offset + size) / pitch));
		if (
			current &&
			current.firstGroup <= Math.max(0, visFirst - margin - extraBefore) &&
			current.lastGroup >= Math.min(groups, visLast + margin + extraAfter)
		) {
			return current;
		}
		const firstGroup = Math.max(0, visFirst - overscan - extraBefore);
		const lastGroup = Math.min(groups, visLast + overscan + extraAfter);
		return {
			firstGroup,
			lastGroup,
			start: Math.max(0, firstGroup * stride - padding),
			end: Math.min(count, lastGroup * stride - padding)
		};
	}

	function nearest(x: number, y: number) {
		const along = ((horizontal ? x : y) - cell / 2) / pitch;
		const across = ((horizontal ? y : x) - cell / 2) / pitch;
		const group = Math.floor(along);
		let best: number | undefined;
		let distance = Infinity;
		for (let candidate = Math.max(0, group - 1); candidate <= Math.min(groups - 1, group + 2); candidate++) {
			const base = candidate * stride;
			const offset = Math.min(stride - 1, padding + count - 1 - base, Math.max(0, padding - base, Math.round(across)));
			const next = (along - candidate) ** 2 + (across - offset) ** 2;
			if (next < distance) {
				distance = next;
				best = base + offset - padding;
			}
		}
		return best === undefined ? undefined : dayAt(best);
	}

	return { first, last, count, horizontal, padding, rows, cols, pitch, cell, indexOf, dayAt, indexAt, cellAt, window, nearest };
}

export type TimelineLayout = ReturnType<typeof timelineLayout>;

export function timelineYears({ first, last }: TimelineRange) {
	const firstYear = yearOf(first);
	const lastYear = yearOf(last);
	return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => ({
		year: firstYear + index,
		offset: Math.max(0, daysBetween(first, String(firstYear + index).padStart(4, '0') + '-01-01'))
	}));
}

export function timelineMonths({ first, last }: TimelineRange, layout: TimelineLayout) {
	const month = asDate(first);
	month.setUTCDate(1);
	const labels: { date: DateKey; column: number; label?: string; year?: number }[] = [];
	for (let date = month.toISOString().slice(0, 10); date <= last; ) {
		const offset = Math.max(0, daysBetween(first, date));
		const january = month.getUTCMonth() === 0;
		labels.push({
			date,
			column: layout.cellAt(offset).column + 1,
			label: january ? undefined : shortMonthFormat.format(month),
			year: offset === 0 || january ? month.getUTCFullYear() : undefined
		});
		month.setUTCMonth(month.getUTCMonth() + 1);
		date = month.toISOString().slice(0, 10);
	}
	return labels;
}
