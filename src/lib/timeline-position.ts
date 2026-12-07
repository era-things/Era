import type { DateKey } from './calendar';
import type { TimelineLayout } from './timeline-grid';
import type { TimelinePosition } from './view-state';

export type TimelineGeometry = { grid: HTMLElement; layout: TimelineLayout };

export function timelineOffset(viewport: HTMLElement, grid: HTMLElement) {
	const bounds = viewport.getBoundingClientRect();
	const rect = grid.getBoundingClientRect();
	return { x: rect.left - bounds.left, y: rect.top - bounds.top };
}

/** Record the calendar cell at the viewport's center and its position relative to that center. */
export function capturePosition(
	viewport: HTMLElement,
	{ grid, layout }: TimelineGeometry,
	offset = timelineOffset(viewport, grid)
): TimelinePosition | null {
	if (!viewport.clientWidth || !viewport.clientHeight) return null;
	const { x, y } = offset;
	const centerX = viewport.clientWidth / 2;
	const centerY = viewport.clientHeight / 2;
	const col = Math.max(0, Math.min(layout.cols - 1, Math.floor((centerX - x) / layout.pitch)));
	const row = Math.max(0, Math.min(layout.rows - 1, Math.floor((centerY - y) / layout.pitch)));
	const index = layout.indexAt(col, row);
	const cell = layout.cellAt(index);
	return { day: layout.dayAt(index), x: x + cell.column * layout.pitch - centerX, y: y + cell.row * layout.pitch - centerY };
}

export function restorePosition(viewport: HTMLElement, geometry: TimelineGeometry, position: TimelinePosition) {
	const cell = dayOffset(viewport, geometry, position.day);
	if (!cell) return;
	viewport.scrollLeft += cell.x - viewport.clientWidth / 2 - position.x;
	viewport.scrollTop += cell.y - viewport.clientHeight / 2 - position.y;
}

function dayOffset(viewport: HTMLElement, { grid, layout }: TimelineGeometry, day: DateKey) {
	if (day < layout.first || day > layout.last) return;
	const { column, row } = layout.cellAt(layout.indexOf(day));
	const offset = timelineOffset(viewport, grid);
	return { x: offset.x + column * layout.pitch, y: offset.y + row * layout.pitch };
}

export type ScrollPlacement = 'nearest' | 'center' | 'edge';

const EDGE_INSET_RATIO = 0.2;
const TODAY_ANCHOR_RATIO = 0.65;
const TODAY_BAND_MIN = 0.6;
const TODAY_BAND_MAX = 0.7;
const TODAY_STICKY_SPAN_RATIO = 0.4;

export function scrollDayIntoView(
	viewport: HTMLElement,
	geometry: TimelineGeometry,
	day: DateKey,
	placement: ScrollPlacement = 'nearest',
	smooth = false,
	today?: DateKey
) {
	const offset = dayOffset(viewport, geometry, day);
	if (!offset) return;
	const { cell } = geometry.layout;
	const style = getComputedStyle(viewport);
	const left = parseFloat(style.scrollPaddingLeft) || 0;
	const right = viewport.clientWidth - (parseFloat(style.scrollPaddingRight) || 0);
	const top = parseFloat(style.scrollPaddingTop) || 0;
	const bottom = viewport.clientHeight - (parseFloat(style.scrollPaddingBottom) || 0);
	const todayOffset =
		placement === 'edge' && today !== undefined ? dayOffset(viewport, geometry, today) : undefined;
	const delta = (start: number, leading: number, trailing: number, todayStart?: number) => {
		if (placement === 'center') return start + cell / 2 - (leading + trailing) / 2;
		const span = trailing - leading;
		if (
			placement === 'edge' &&
			todayStart !== undefined &&
			span > cell &&
			Math.abs(start - todayStart) <= span * TODAY_STICKY_SPAN_RATIO
		) {
			const targetToday = Math.min(
				trailing - cell,
				Math.max(leading, leading + span * TODAY_ANCHOR_RATIO - cell / 2)
			);
			const todayDelta = todayStart - targetToday;
			const resultingStart = start - todayDelta;
			if (resultingStart >= leading && resultingStart + cell <= trailing) {
				const todayRatio = (todayStart + cell / 2 - leading) / span;
				const inStickyBand = todayRatio >= TODAY_BAND_MIN && todayRatio <= TODAY_BAND_MAX;
				const dayInView = start >= leading && start + cell <= trailing;
				return inStickyBand && dayInView ? 0 : todayDelta;
			}
		}
		if (start >= leading && start + cell <= trailing) return 0;
		if (placement === 'edge' && span > cell) {
			const inset = Math.max(0, span * EDGE_INSET_RATIO - cell / 2);
			const target = start < leading ? leading + inset : trailing - inset - cell;
			return start - Math.min(trailing - cell, Math.max(leading, target));
		}
		if (start < leading) return start - leading;
		return Math.max(0, start + cell - trailing);
	};
	const leftDelta =
		viewport.scrollWidth > viewport.clientWidth
			? delta(offset.x, left, right, todayOffset?.x)
			: 0;
	const topDelta =
		viewport.scrollHeight > viewport.clientHeight
			? delta(offset.y, top, bottom, todayOffset?.y)
			: 0;
	if (!leftDelta && !topDelta) return;
	if (smooth) {
		viewport.scrollBy({ left: leftDelta, top: topDelta, behavior: 'smooth' });
	} else {
		viewport.scrollLeft += leftDelta;
		viewport.scrollTop += topDelta;
	}
}
