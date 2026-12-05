import type { DateKey } from './calendar';
import type { EraSummary } from './calendar-view';
import type { Era } from './eras';
import type { TimelineLayout } from './timeline-grid';

type DayRange = { start: number; end: number };
type Bar = { left: number; width: number };

function timelineBar({ start, end }: DayRange, { padding, pitch, cell }: TimelineLayout): Bar {
	const first = start + padding;
	const last = end - 1 + padding;
	const left = Math.floor(first / 7) * pitch + ((first % 7) / 7) * cell;
	const right = Math.floor(last / 7) * pitch + (((last % 7) + 1) / 7) * cell;
	return { left, width: right - left };
}

export function eraGantt(
	eras: readonly Era[],
	summaries: Readonly<Record<string, EraSummary>>,
	today: DateKey,
	layout: TimelineLayout
) {
	const rows = eras.flatMap((era) => {
		const summary = summaries[era.id];
		const active = era.autoMarkedThrough !== undefined;
		const first = summary?.earliest ?? era.autoMarkedThrough;
		const latest = summary?.latest ?? era.autoMarkedThrough;
		const last = active && (!latest || latest < today) ? today : latest;
		if (!first || !last || first > layout.last || last < layout.first) return [];
		const range = {
			start: Math.max(0, layout.indexOf(first)),
			end: Math.min(layout.count, layout.indexOf(last) + 1)
		};
		return [{ era, active, first, last, bar: timelineBar(range, layout) }];
	});
	rows.sort(
		(a, b) =>
			(b.active ? today : b.last).localeCompare(a.active ? today : a.last) ||
			Number(b.active) - Number(a.active) ||
			b.first.localeCompare(a.first) ||
			a.era.name.localeCompare(b.era.name)
	);
	return rows;
}
