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

export function scrollDayIntoView(viewport: HTMLElement, geometry: TimelineGeometry, day: DateKey, center: boolean) {
	const offset = dayOffset(viewport, geometry, day);
	if (!offset) return;
	const { cell } = geometry.layout;
	const style = getComputedStyle(viewport);
	const left = parseFloat(style.scrollPaddingLeft);
	const right = viewport.clientWidth - parseFloat(style.scrollPaddingRight);
	const top = parseFloat(style.scrollPaddingTop);
	const bottom = viewport.clientHeight - parseFloat(style.scrollPaddingBottom);
	const delta = (start: number, leading: number, trailing: number) => {
		if (center) return start + cell / 2 - (leading + trailing) / 2;
		if (start < leading) return start - leading;
		return Math.max(0, start + cell - trailing);
	};
	viewport.scrollLeft += delta(offset.x, left, right);
	viewport.scrollTop += delta(offset.y, top, bottom);
}
