import type { DateKey } from './calendar';
import { locationPalette, type Location, type LocationDays } from './locations';
import { TIMELINE_GAP, type TimelineLayout } from './timeline-grid';

export type LocationLayer = {
	key: string;
	path: string;
	fill: string;
	stroke: string;
};

type Edge = {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	dir: 0 | 1 | 2 | 3;
	coord: number;
};

type Point = { x: number; y: number };

function locationLayerStyle(location: Location, future: boolean) {
	const { medium, bright } = locationPalette(location);
	return future
		? {
				fill: `color-mix(in srgb, ${medium} 16%, var(--paper))`,
				stroke: `color-mix(in srgb, ${bright} 22%, var(--paper))`
			}
		: {
				fill: `color-mix(in srgb, ${medium} 32%, var(--paper))`,
				stroke: `color-mix(in srgb, ${bright} 44%, var(--paper))`
			};
}

function roundedPolygonPath(points: Point[], radius: number) {
	const count = points.length;
	if (count < 3) return '';
	const corners = points.map((p, index) => {
		const prev = points[(index - 1 + count) % count];
		const next = points[(index + 1) % count];
		const dx1 = p.x - prev.x;
		const dy1 = p.y - prev.y;
		const dx2 = next.x - p.x;
		const dy2 = next.y - p.y;
		const len1 = Math.hypot(dx1, dy1);
		const len2 = Math.hypot(dx2, dy2);
		const r = Math.min(radius, len1 / 2, len2 / 2);
		return {
			p,
			in: { x: p.x - (dx1 / len1) * r, y: p.y - (dy1 / len1) * r },
			out: { x: p.x + (dx2 / len2) * r, y: p.y + (dy2 / len2) * r }
		};
	});

	let d = `M${corners[0].out.x.toFixed(2)} ${corners[0].out.y.toFixed(2)}`;
	for (let i = 1; i <= count; i++) {
		const c = corners[i % count];
		d += `L${c.in.x.toFixed(2)} ${c.in.y.toFixed(2)}Q${c.p.x.toFixed(2)} ${c.p.y.toFixed(2)} ${c.out.x.toFixed(2)} ${c.out.y.toFixed(2)}`;
	}
	return d + 'Z';
}

function buildTerritoryPath(
	coords: readonly { column: number; row: number }[],
	layout: TimelineLayout
) {
	const cellSet = new Set(coords.map(({ column, row }) => `${column},${row}`));
	const has = (col: number, row: number) => cellSet.has(`${col},${row}`);

	const gap = TIMELINE_GAP;
	const pad = gap / 2 - 0.75;
	const outerPad = gap - 1;
	const maxGridCol = layout.cols - 1;
	const maxGridRow = layout.rows - 1;
	const pitch = layout.pitch;
	const cell = layout.cell;

	const leftX = (col: number) => col * pitch - (col === 0 ? outerPad : pad);
	const rightX = (col: number) => col * pitch + cell + (col === maxGridCol ? outerPad : pad);
	const topY = (row: number) => row * pitch - (row === 0 ? outerPad : pad);
	const bottomY = (row: number) => row * pitch + cell + (row === maxGridRow ? outerPad : pad);

	const byStart = new Map<string, Edge[]>();
	const addEdge = (edge: Edge) => {
		const key = `${edge.x1},${edge.y1}`;
		const list = byStart.get(key);
		if (list) list.push(edge);
		else byStart.set(key, [edge]);
	};

	for (const { column: c, row: r } of coords) {
		if (!has(c, r - 1)) addEdge({ x1: c, y1: r, x2: c + 1, y2: r, dir: 0, coord: topY(r) });
		if (!has(c + 1, r))
			addEdge({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1, dir: 1, coord: rightX(c) });
		if (!has(c, r + 1))
			addEdge({ x1: c + 1, y1: r + 1, x2: c, y2: r + 1, dir: 2, coord: bottomY(r) });
		if (!has(c - 1, r)) addEdge({ x1: c, y1: r + 1, x2: c, y2: r, dir: 3, coord: leftX(c) });
	}

	const used = new Set<Edge>();
	const cornerRadius = Math.min(5, cell * 0.25);
	let d = '';

	for (const edgeList of byStart.values()) {
		for (const startEdge of edgeList) {
			if (used.has(startEdge)) continue;
			const rawEdges: Edge[] = [];
			let current: Edge | undefined = startEdge;
			while (current && !used.has(current)) {
				used.add(current);
				rawEdges.push(current);
				const nextOptions: Edge[] | undefined = byStart
					.get(`${current.x2},${current.y2}`)
					?.filter((candidate) => !used.has(candidate));
				if (!nextOptions?.length) break;
				// Turn CW first to keep interior regions non-crossing at diagonal pinches.
				const cwOrder: number[] = [(current.dir + 1) % 4, current.dir, (current.dir + 3) % 4];
				let chosen: Edge | undefined;
				for (const dir of cwOrder) {
					chosen = nextOptions.find((edge) => edge.dir === dir);
					if (chosen) break;
				}
				current = chosen ?? nextOptions[0];
			}
			if (rawEdges.length < 4) continue;

			const merged: Edge[] = [];
			for (const edge of rawEdges) {
				const prev = merged.at(-1);
				if (prev && prev.dir === edge.dir && prev.coord === edge.coord) {
					prev.x2 = edge.x2;
					prev.y2 = edge.y2;
				} else {
					merged.push({ ...edge });
				}
			}
			if (
				merged.length > 1 &&
				merged[0].dir === merged.at(-1)!.dir &&
				merged[0].coord === merged.at(-1)!.coord
			) {
				const tail = merged.pop()!;
				merged[0].x1 = tail.x1;
				merged[0].y1 = tail.y1;
			}

			const vertices: Point[] = [];
			for (let i = 0; i < merged.length; i++) {
				const prev = merged[(i - 1 + merged.length) % merged.length];
				const next = merged[i];
				vertices.push(
					prev.dir % 2 === 0 ? { x: next.coord, y: prev.coord } : { x: prev.coord, y: next.coord }
				);
			}
			d += roundedPolygonPath(vertices, cornerRadius);
		}
	}

	return d;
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

	const groups = new Map<
		string,
		{ location: Location; future: boolean; coords: { column: number; row: number }[] }
	>();

	for (let index = clampedStart; index < clampedEnd; index++) {
		const day = layout.dayAt(index);
		const id = locationDays[day];
		const location = id ? byId.get(id) : undefined;
		if (!location) continue;
		const future = day > today;
		const key = `${location.id}:${future ? 'f' : 'p'}`;
		let group = groups.get(key);
		if (!group) groups.set(key, (group = { location, future, coords: [] }));
		group.coords.push(layout.cellAt(index));
	}

	const layers: LocationLayer[] = [];
	for (const [key, { location, future, coords }] of groups) {
		const path = buildTerritoryPath(coords, layout);
		if (!path) continue;
		const { fill, stroke } = locationLayerStyle(location, future);
		layers.push({ key, path, fill, stroke });
	}
	return layers;
}
