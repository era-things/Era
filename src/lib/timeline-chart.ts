export type TimelinePointer = {
	index: number;
	x: number;
	y: number;
	barY?: number;
};

export const CHART_COLUMNS_PER_CHUNK = 16;

export function chartChunkRange(firstColumn: number, lastColumn: number, length: number) {
	const start = Math.floor(firstColumn / CHART_COLUMNS_PER_CHUNK) * CHART_COLUMNS_PER_CHUNK;
	const end = Math.min(Math.ceil(lastColumn / CHART_COLUMNS_PER_CHUNK) * CHART_COLUMNS_PER_CHUNK, length);
	return { start, end };
}

export function chartPointerAt(
	event: PointerEvent & { currentTarget: HTMLElement },
	cell: number,
	pitch: number
): TimelinePointer | undefined {
	if (event.pointerType !== 'mouse') return undefined;
	const { left, top } = event.currentTarget.getBoundingClientRect();
	const x = event.clientX - left;
	const index = Math.floor((x + (pitch - cell) / 2) / pitch);
	const barX = x - index * pitch;
	return {
		index,
		x: event.clientX,
		y: event.clientY,
		barY: barX >= 0 && barX < cell ? event.clientY - top : undefined
	};
}

export function watchViewportScroll(node: HTMLElement, onScroll: () => void) {
	const viewport = node.closest('.timeline-scroll');
	viewport?.addEventListener('scroll', onScroll, { passive: true });
	return {
		destroy: () => viewport?.removeEventListener('scroll', onScroll)
	};
}
