import type { DateKey } from './calendar';
import { locationPalette, type Location, type LocationDays } from './locations';
import { TIMELINE_GAP, type TimelineLayout } from './timeline-grid';

export type LocationLayer = {
	key: string;
	path: string;
	fill: string;
};

function locationBandFill(location: Location, future: boolean) {
	const { bright } = locationPalette(location);
	const base = `color-mix(in srgb, ${bright} 42%, var(--paper))`;
	return future ? `color-mix(in srgb, ${base} 40%, var(--paper))` : base;
}

type Rect = { x: number; y: number; width: number; height: number };

function rectPath({ x, y, width, height }: Rect) {
	return `M${x} ${y}h${width}v${height}h${-width}Z`;
}

export function timelineLocationBands(
	layout: TimelineLayout,
	locations: readonly Location[],
	locationDays: LocationDays,
	today: DateKey,
	startIndex: number,
	endIndex: number
): LocationLayer[] {
	if (!locations.length) return [];
	const byId = new Map(locations.map((item) => [item.id, item]));
	const clampedStart = Math.max(0, startIndex);
	const clampedEnd = Math.min(layout.count, endIndex);
	if (clampedStart >= clampedEnd) return [];

	const gap = TIMELINE_GAP;
	const pad = gap / 2;
	const outerPad = gap;
	const maxGridCol = layout.cols - 1;
	const maxGridRow = layout.rows - 1;
	const pitch = layout.pitch;
	const cell = layout.cell;
	const leftX = (col: number) => col * pitch - (col === 0 ? outerPad : pad);
	const rightX = (col: number) => col * pitch + cell + (col === maxGridCol ? outerPad : pad);
	const topY = (row: number) => row * pitch - (row === 0 ? outerPad : pad);
	const bottomY = (row: number) => row * pitch + cell + (row === maxGridRow ? outerPad : pad);

	type Run = { id: string; future: boolean; fill: string; colStart: number; colEnd: number; row: number };
	const runsByRow = new Map<number, Run[]>();
	const groupInfo = new Map<string, { id: string; future: boolean; fill: string; rects: Rect[] }>();

	// Collect per-row horizontal spans in cell coordinates
	const rowCells = new Map<number, Map<number, { id: string; future: boolean; fill: string }>>();
	let minRow = Infinity;
	let maxRow = -Infinity;

	for (let index = clampedStart; index < clampedEnd; index++) {
		const day = layout.dayAt(index);
		const id = locationDays[day];
		const location = id ? byId.get(id) : undefined;
		if (!location) continue;
		const { column, row } = layout.cellAt(index);
		const future = day > today;
		const fill = locationBandFill(location, future);
		let cols = rowCells.get(row);
		if (!cols) rowCells.set(row, (cols = new Map()));
		cols.set(column, { id: location.id, future, fill });
		if (row < minRow) minRow = row;
		if (row > maxRow) maxRow = row;
	}

	if (!Number.isFinite(minRow)) return [];

	for (let row = minRow; row <= maxRow; row++) {
		const cols = rowCells.get(row);
		if (!cols) continue;
		const sorted = [...cols.entries()].sort((a, b) => a[0] - b[0]);
		const rowRuns: Run[] = [];
		for (const [col, info] of sorted) {
			const prev = rowRuns.at(-1);
			if (
				prev &&
				prev.colEnd + 1 === col &&
				prev.id === info.id &&
				prev.future === info.future
			) {
				prev.colEnd = col;
			} else {
				rowRuns.push({ ...info, colStart: col, colEnd: col, row });
			}
		}
		runsByRow.set(row, rowRuns);
	}

	// Emit padded rects for every run, merging identical vertically adjacent spans and bridging partial row seams
	const mergedBlocks: { key: string; id: string; future: boolean; fill: string; colStart: number; colEnd: number; rowStart: number; rowEnd: number }[] = [];
	let activeBlocks = new Map<string, (typeof mergedBlocks)[number]>();

	for (let row = minRow; row <= maxRow; row++) {
		const nextBlocks = new Map<string, (typeof mergedBlocks)[number]>();
		for (const run of runsByRow.get(row) ?? []) {
			const spanKey = `${run.id}:${run.future ? 1 : 0}:${run.colStart}:${run.colEnd}`;
			const ongoing = activeBlocks.get(spanKey);
			if (ongoing && ongoing.rowEnd === row - 1) {
				ongoing.rowEnd = row;
				nextBlocks.set(spanKey, ongoing);
			} else {
				const block = {
					key: `${spanKey}:${row}`,
					id: run.id,
					future: run.future,
					fill: run.fill,
					colStart: run.colStart,
					colEnd: run.colEnd,
					rowStart: row,
					rowEnd: row
				};
				mergedBlocks.push(block);
				nextBlocks.set(spanKey, block);
			}
		}
		activeBlocks = nextBlocks;
	}

	const addRect = (id: string, future: boolean, fill: string, rect: Rect) => {
		const key = `${id}:${future ? 'f' : 'p'}`;
		let entry = groupInfo.get(key);
		if (!entry) groupInfo.set(key, (entry = { id, future, fill, rects: [] }));
		entry.rects.push(rect);
	};

	for (const b of mergedBlocks) {
		const x = leftX(b.colStart);
		const y = topY(b.rowStart);
		addRect(b.id, b.future, b.fill, {
			x,
			y,
			width: rightX(b.colEnd) - x,
			height: bottomY(b.rowEnd) - y
		});
	}

	// Bridge shared boundaries between rows of different widths so DPI scaling cannot show subpixel seams
	for (let row = minRow; row < maxRow; row++) {
		const topRuns = runsByRow.get(row);
		const bottomRuns = runsByRow.get(row + 1);
		if (!topRuns || !bottomRuns) continue;
		const seamY = row * pitch + cell + pad;
		for (const top of topRuns) {
			for (const bottom of bottomRuns) {
				if (top.id !== bottom.id || top.future !== bottom.future) continue;
				if (top.colStart === bottom.colStart && top.colEnd === bottom.colEnd) continue;
				const overlapStart = Math.max(top.colStart, bottom.colStart);
				const overlapEnd = Math.min(top.colEnd, bottom.colEnd);
				if (overlapStart > overlapEnd) continue;
				const x = leftX(overlapStart);
				addRect(top.id, top.future, top.fill, {
					x,
					y: seamY - 1,
					width: rightX(overlapEnd) - x,
					height: 2
				});
			}
		}
	}

	return [...groupInfo.entries()].map(([key, { fill, rects }]) => ({
		key,
		fill,
		path: rects.map(rectPath).join('')
	}));
}
