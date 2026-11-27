import type { DateKey } from './calendar';
import type { TimelinePosition } from './view-state';

/** Record a day near the viewport's center, including its offset from that center. */
export function capturePosition(viewport: HTMLElement): TimelinePosition | null {
	const grid = viewport.querySelector<HTMLElement>('.vertical-days, .horizontal-days');
	if (!grid || !viewport.clientWidth || !viewport.clientHeight) return null;
	const bounds = viewport.getBoundingClientRect();
	const rect = grid.getBoundingClientRect();
	const style = getComputedStyle(grid);
	const columns = style.gridTemplateColumns.split(' ').length;
	const rows = style.gridTemplateRows.split(' ').length;
	const cell = grid.querySelector<HTMLElement>('.day');
	if (!cell) return null;
	const column = Math.max(
		0,
		Math.min(
			columns - 1,
			Math.floor(
				(bounds.left + viewport.clientWidth / 2 - rect.left) /
					(cell.offsetWidth + parseFloat(style.columnGap))
			)
		)
	);
	const row = Math.max(
		0,
		Math.min(
			rows - 1,
			Math.floor(
				(bounds.top + viewport.clientHeight / 2 - rect.top) /
					(cell.offsetHeight + parseFloat(style.rowGap))
			)
		)
	);
	const index = style.gridAutoFlow === 'column' ? column * rows + row : row * columns + column;
	const day = grid.children[Math.min(index, grid.children.length - 1)] as HTMLElement;
	if (!day?.classList.contains('day')) return null;
	const anchor = day.getBoundingClientRect();
	return {
		day: day.id.slice(4),
		x: anchor.left - bounds.left - viewport.clientWidth / 2,
		y: anchor.top - bounds.top - viewport.clientHeight / 2
	};
}

/** Scroll only the timeline, leaving the document and day editor untouched. */
export function restorePosition(viewport: HTMLElement, position: TimelinePosition) {
	const day = viewport.querySelector<HTMLElement>('#day-' + position.day);
	if (!day) return;
	const bounds = viewport.getBoundingClientRect();
	const anchor = day.getBoundingClientRect();
	viewport.scrollLeft += anchor.left - bounds.left - viewport.clientWidth / 2 - position.x;
	viewport.scrollTop += anchor.top - bounds.top - viewport.clientHeight / 2 - position.y;
}

/** Find a visible day cell near the viewport center to anchor scroll across zoom changes. */
export function findCenterDay(viewport: HTMLElement): Element | null {
	const grid = viewport.querySelector('.vertical-days, .horizontal-days')?.getBoundingClientRect();
	if (!grid) return null;
	const bounds = viewport.getBoundingClientRect();
	const x = Math.max(
		grid.left + 6,
		Math.min(bounds.left + viewport.clientWidth / 2, grid.right - 6)
	);
	const y = Math.max(
		grid.top + 6,
		Math.min(bounds.top + viewport.clientHeight / 2, grid.bottom - 6)
	);
	for (const [dx, dy] of [
		[0, 0],
		[4, 0],
		[0, 4],
		[4, 4],
		[-4, -4]
	]) {
		const candidate = document.elementFromPoint(x + dx, y + dy)?.closest('.day');
		if (candidate?.classList.contains('day') && viewport.contains(candidate)) return candidate;
	}
	return null;
}

/** Focus and scroll a rendered day square into view without shifting outer containers unnecessarily. */
export function scrollDayIntoView(key: DateKey, center = false, focus = true): void {
	const element = document.getElementById('day-' + key);
	if (focus) element?.focus({ preventScroll: true });
	// Nearest leaves the viewport untouched while the destination is visible.
	element?.scrollIntoView({
		block: center ? 'center' : 'nearest',
		inline: center ? 'center' : 'nearest',
		behavior: 'instant'
	});
}

/** Keep the day nearest the viewport center pinned across an async zoom update. */
export async function zoomViewport(
	viewport: HTMLElement,
	isActive: () => boolean,
	applyZoom: () => Promise<void>
): Promise<boolean> {
	const anchor = findCenterDay(viewport);
	const before = anchor?.getBoundingClientRect();
	await applyZoom();
	if (!isActive()) return false;
	if (anchor && before) {
		const after = anchor.getBoundingClientRect();
		viewport.scrollTop += after.top - before.top;
		viewport.scrollLeft += after.left - before.left;
	}
	return true;
}
