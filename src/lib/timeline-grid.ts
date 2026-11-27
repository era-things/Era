import {
	asDate,
	daysBetween,
	shortMonthFormat,
	yearOf,
	type CalendarDay,
	type DateKey
} from './calendar';

export function visibleTimelineDays(
	range: CalendarDay[],
	dayLimit: number | undefined,
	selected: DateKey,
	today: DateKey
): CalendarDay[] {
	if (dayLimit === undefined || dayLimit >= range.length) return range;
	const center = Math.floor(dayLimit / 2);
	const selectedIndex = daysBetween(range[0].key, selected);
	const todayIndex = daysBetween(range[0].key, today);
	const recentStart = Math.max(0, Math.min(todayIndex - center, range.length - dayLimit));
	const start =
		selectedIndex >= recentStart && selectedIndex < recentStart + dayLimit
			? recentStart
			: Math.max(0, Math.min(selectedIndex - center, range.length - dayLimit));
	return range.slice(start, start + dayLimit);
}

export function timelineYears(days: CalendarDay[]) {
	const firstYear = yearOf(days[0].key);
	const lastYear = yearOf(days[days.length - 1].key);
	return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => ({
		year: firstYear + index,
		offset: Math.max(
			0,
			daysBetween(days[0].key, String(firstYear + index).padStart(4, '0') + '-01-01')
		)
	}));
}

export function timelineMonths(days: CalendarDay[], padding: number) {
	const first = days[0].key;
	const last = days[days.length - 1].key;
	const month = asDate(first);
	month.setUTCDate(1);
	const labels: { date: DateKey; column: number; label?: string; year?: number }[] = [];
	for (let date = month.toISOString().slice(0, 10); date <= last; ) {
		const offset = Math.max(0, daysBetween(first, date));
		const january = month.getUTCMonth() === 0;
		labels.push({
			date,
			column: Math.floor((padding + offset) / 7) + 1,
			label: january ? undefined : shortMonthFormat.format(month),
			year: offset === 0 || january ? month.getUTCFullYear() : undefined
		});
		month.setUTCMonth(month.getUTCMonth() + 1);
		date = month.toISOString().slice(0, 10);
	}
	return labels;
}

export function nearestGridDay({
	clientX,
	clientY,
	grid,
	cellSize,
	horizontal,
	verticalColumns,
	padding,
	days
}: {
	clientX: number;
	clientY: number;
	grid: HTMLDivElement;
	cellSize: number;
	horizontal: boolean;
	verticalColumns: number;
	padding: number;
	days: CalendarDay[];
}): DateKey | undefined {
	const { left, top } = grid.getBoundingClientRect();
	const pitch = cellSize + parseFloat(getComputedStyle(grid).columnGap);
	const x = (clientX - left - cellSize / 2) / pitch;
	const y = (clientY - top - cellSize / 2) / pitch;
	const [major, minor] = horizontal ? [x, y] : [y, x];
	const stride = horizontal ? 7 : verticalColumns;
	const first = horizontal ? padding : 0;
	const last = first + days.length - 1;
	const group = Math.floor(major);
	let nearest: DateKey | undefined;
	let nearestDistance = Infinity;
	// Include neighbors so partial weeks or rows can resolve to a real day.
	for (
		let candidate = Math.max(0, group - 1);
		candidate <= Math.min(Math.floor(last / stride), group + 2);
		candidate++
	) {
		const base = candidate * stride;
		const offset = Math.min(stride - 1, last - base, Math.max(0, first - base, Math.round(minor)));
		const distance = (major - candidate) ** 2 + (minor - offset) ** 2;
		if (distance < nearestDistance) {
			nearestDistance = distance;
			nearest = days[base + offset - first].key;
		}
	}
	return nearest;
}
