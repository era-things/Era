import spriteUrl from 'lucide-static/sprite.svg?url';
import type { DateKey } from './calendar';
import type { BackdropLayer } from './timeline-backdrops';
import { TIMELINE_GAP, type TimelineLayout } from './timeline-grid';

export type Rgb = readonly [number, number, number];

export type TimelineTheme = {
	ink: string;
	paper: string;
	accent: string;
	danger: string;
	inkRgb: Rgb;
	paperRgb: Rgb;
	accentRgb: Rgb;
	dangerRgb: Rgb;
	gridDayRgb: Rgb;
};

export type ChunkCellEntry = {
	index: number;
	day: DateKey;
	x: number;
	y: number;
	future: boolean;
	isToday: boolean;
	inRange: boolean;
	shadeRgb?: Rgb;
	iconName?: string;
	reminderMarked: boolean;
};

export const VERTICAL_ROWS_PER_CHUNK = 16;
export const HORIZONTAL_COLS_PER_CHUNK = 32;
export const CHUNK_BLEED = 6;

const DEFAULT_INK = '#28352f';
const DEFAULT_PAPER = '#f5f6f3';
const DEFAULT_ACCENT = '#23695b';
const DEFAULT_DANGER = '#a02d2d';
const DEFAULT_GRID_SHADE = '#d9ded9';

const colorRgbCache = new Map<string, Rgb>();
let probeCtx: CanvasRenderingContext2D | null | undefined;

function getProbeCtx(): CanvasRenderingContext2D | null {
	if (probeCtx !== undefined) return probeCtx;
	if (typeof document === 'undefined') return (probeCtx = null);
	const canvas = document.createElement('canvas');
	canvas.width = 1;
	canvas.height = 1;
	probeCtx = canvas.getContext('2d', { willReadFrequently: true });
	return probeCtx;
}

export function parseCssColorToRgb(expr: string, fallback: Rgb = [139, 147, 144]): Rgb {
	if (expr.length === 7 && expr[0] === '#') {
		const r = Number.parseInt(expr.slice(1, 3), 16);
		const g = Number.parseInt(expr.slice(3, 5), 16);
		const b = Number.parseInt(expr.slice(5, 7), 16);
		if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
	}
	const cached = colorRgbCache.get(expr);
	if (cached) return cached;
	const ctx = getProbeCtx();
	if (!ctx) return fallback;
	ctx.clearRect(0, 0, 1, 1);
	ctx.fillStyle = '#000000';
	ctx.fillStyle = expr;
	ctx.fillRect(0, 0, 1, 1);
	const data = ctx.getImageData(0, 0, 1, 1).data;
	const rgb: Rgb = [data[0], data[1], data[2]];
	if (colorRgbCache.size >= 20_000) colorRgbCache.clear();
	colorRgbCache.set(expr, rgb);
	return rgb;
}

export function substituteThemeVars(expr: string, theme: Pick<TimelineTheme, 'ink' | 'paper'>): string {
	if (!expr.includes('var(')) return expr;
	return expr.replaceAll('var(--ink)', theme.ink).replaceAll('var(--paper)', theme.paper);
}

export function resolveTheme(element: HTMLElement | undefined, timelineColor?: string): TimelineTheme {
	const style = element ? getComputedStyle(element) : undefined;
	const ink = style?.getPropertyValue('--ink').trim() || DEFAULT_INK;
	const paper = style?.getPropertyValue('--paper').trim() || DEFAULT_PAPER;
	const accent = style?.getPropertyValue('--accent').trim() || DEFAULT_ACCENT;
	const danger = style?.getPropertyValue('--danger').trim() || DEFAULT_DANGER;
	const gridDayRaw = timelineColor
		? `color-mix(in srgb, ${timelineColor} 24%, ${paper})`
		: style?.getPropertyValue('--grid-day-color').trim() || DEFAULT_GRID_SHADE;
	const inkRgb = parseCssColorToRgb(ink, [40, 53, 47]);
	const paperRgb = parseCssColorToRgb(paper, [245, 246, 243]);
	const accentRgb = parseCssColorToRgb(accent, [35, 105, 91]);
	const dangerRgb = parseCssColorToRgb(danger, [160, 45, 45]);
	const gridDayRgb = parseCssColorToRgb(
		substituteThemeVars(gridDayRaw, { ink, paper }),
		[217, 222, 217]
	);
	return { ink, paper, accent, danger, inkRgb, paperRgb, accentRgb, dangerRgb, gridDayRgb };
}

function mixRgb(a: Rgb, b: Rgb, aWeight: number): Rgb {
	const bWeight = 1 - aWeight;
	return [
		Math.round(a[0] * aWeight + b[0] * bWeight),
		Math.round(a[1] * aWeight + b[1] * bWeight),
		Math.round(a[2] * aWeight + b[2] * bWeight)
	];
}

function rgbCss(rgb: Rgb, alpha = 1): string {
	return alpha >= 1 ? `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})` : `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / ${alpha})`;
}

// --- Icon Path2D sprite parser ---

const iconPathCache = new Map<string, Path2D>();
let spriteSymbols: Map<string, Element> | undefined;
let spritePromise: Promise<void> | undefined;
const spriteListeners = new Set<() => void>();

function seedBuiltInIcons() {
	if (typeof Path2D === 'undefined') return;
	if (!iconPathCache.has('bookmark')) {
		iconPathCache.set('bookmark', new Path2D('m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'));
	}
	if (!iconPathCache.has('circle-alert')) {
		const alert = new Path2D();
		alert.arc(12, 12, 10, 0, Math.PI * 2);
		alert.moveTo(12, 8);
		alert.lineTo(12, 12);
		alert.moveTo(12, 16);
		alert.lineTo(12.01, 16);
		iconPathCache.set('circle-alert', alert);
	}
}

function numAttr(el: Element, name: string, fallback = 0): number {
	const raw = el.getAttribute(name);
	if (raw === null) return fallback;
	const parsed = Number.parseFloat(raw);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function appendElementToPath(el: Element, path: Path2D, symbols: Map<string, Element>, visiting: Set<string>) {
	const tag = el.tagName.toLowerCase();
	switch (tag) {
		case 'path': {
			const d = el.getAttribute('d');
			if (d) path.addPath(new Path2D(d));
			break;
		}
		case 'rect': {
			const x = numAttr(el, 'x');
			const y = numAttr(el, 'y');
			const w = numAttr(el, 'width');
			const h = numAttr(el, 'height');
			const rx = numAttr(el, 'rx', numAttr(el, 'ry'));
			if (rx > 0) path.roundRect(x, y, w, h, rx);
			else path.rect(x, y, w, h);
			break;
		}
		case 'circle': {
			const cx = numAttr(el, 'cx');
			const cy = numAttr(el, 'cy');
			const r = numAttr(el, 'r');
			path.moveTo(cx + r, cy);
			path.arc(cx, cy, r, 0, Math.PI * 2);
			break;
		}
		case 'ellipse': {
			const cx = numAttr(el, 'cx');
			const cy = numAttr(el, 'cy');
			const rx = numAttr(el, 'rx');
			const ry = numAttr(el, 'ry');
			path.moveTo(cx + rx, cy);
			path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
			break;
		}
		case 'line': {
			path.moveTo(numAttr(el, 'x1'), numAttr(el, 'y1'));
			path.lineTo(numAttr(el, 'x2'), numAttr(el, 'y2'));
			break;
		}
		case 'polyline':
		case 'polygon': {
			const pts = (el.getAttribute('points') ?? '')
				.trim()
				.split(/[\s,]+/)
				.map(Number);
			if (pts.length >= 2 && pts.every(Number.isFinite)) {
				path.moveTo(pts[0], pts[1]);
				for (let i = 2; i + 1 < pts.length; i += 2) {
					path.lineTo(pts[i], pts[i + 1]);
				}
				if (tag === 'polygon') path.closePath();
			}
			break;
		}
		case 'use': {
			const ref = (el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? '').replace(/^#/, '');
			if (ref && !visiting.has(ref)) {
				const target = symbols.get(ref);
				if (target) {
					visiting.add(ref);
					for (const child of target.children) appendElementToPath(child, path, symbols, visiting);
				}
			}
			break;
		}
	}
}

export function ensureIconSpriteLoaded(onLoaded: () => void): void {
	seedBuiltInIcons();
	if (spriteSymbols || typeof fetch === 'undefined') return;
	spriteListeners.add(onLoaded);
	spritePromise ??= fetch(spriteUrl)
		.then((res) => (res.ok ? res.text() : ''))
		.then((text) => {
			if (!text || typeof DOMParser === 'undefined') return;
			const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
			const map = new Map<string, Element>();
			for (const symbol of doc.querySelectorAll('symbol[id]')) {
				map.set(symbol.id, symbol);
			}
			spriteSymbols = map;
			for (const listener of spriteListeners) listener();
			spriteListeners.clear();
		})
		.catch(() => {
			spriteListeners.clear();
		});
}

export function getIconPath(name: string): Path2D | undefined {
	seedBuiltInIcons();
	const cached = iconPathCache.get(name);
	if (cached) return cached;
	if (!spriteSymbols || typeof Path2D === 'undefined') return undefined;
	const symbol = spriteSymbols.get(name);
	if (!symbol) return undefined;
	const path = new Path2D();
	const visiting = new Set([name]);
	for (const child of symbol.children) {
		appendElementToPath(child, path, spriteSymbols, visiting);
	}
	iconPathCache.set(name, path);
	return path;
}

// --- Chunk calculation & rendering ---

export type GridChunk = {
	key: string;
	firstGroup: number;
	lastGroup: number;
	originX: number;
	originY: number;
	width: number;
	height: number;
	clipLeft: number;
	clipTop: number;
	clipRight: number;
	clipBottom: number;
	start: number;
	end: number;
};

export function timelineChunksForWindow(
	layout: TimelineLayout,
	start: number,
	end: number
): GridChunk[] {
	if (end <= start || layout.count === 0) return [];
	const stride = layout.horizontal ? layout.rows : layout.cols;
	const totalGroups = layout.horizontal ? layout.cols : layout.rows;
	const chunkSize = layout.horizontal ? HORIZONTAL_COLS_PER_CHUNK : VERTICAL_ROWS_PER_CHUNK;
	const firstSlot = start + layout.padding;
	const lastSlot = end - 1 + layout.padding;
	const minGroup = Math.max(0, Math.floor(firstSlot / stride));
	const maxGroup = Math.min(totalGroups - 1, Math.floor(lastSlot / stride));
	const firstChunk = Math.floor(minGroup / chunkSize);
	const lastChunk = Math.floor(maxGroup / chunkSize);
	const { pitch, cell } = layout;
	const gridWidth = layout.cols * pitch - TIMELINE_GAP;
	const gridHeight = layout.rows * pitch - TIMELINE_GAP;
	const halfGap = TIMELINE_GAP / 2;
	const chunks: GridChunk[] = [];

	for (let chunkIndex = firstChunk; chunkIndex <= lastChunk; chunkIndex++) {
		const firstGroup = chunkIndex * chunkSize;
		const lastGroup = Math.min(totalGroups, firstGroup + chunkSize);
		const chunkStart = Math.max(0, firstGroup * stride - layout.padding);
		const chunkEnd = Math.min(layout.count, lastGroup * stride - layout.padding);
		if (chunkEnd <= chunkStart) continue;

		const originX = layout.horizontal ? firstGroup * pitch : 0;
		const originY = layout.horizontal ? 0 : firstGroup * pitch;
		const width = layout.horizontal
			? (lastGroup - firstGroup) * pitch - TIMELINE_GAP
			: gridWidth;
		const height = layout.horizontal
			? gridHeight
			: (lastGroup - firstGroup) * pitch - TIMELINE_GAP;

		const clipLeft = layout.horizontal
			? firstGroup === 0
				? originX - CHUNK_BLEED
				: originX - halfGap
			: -CHUNK_BLEED;
		const clipRight = layout.horizontal
			? lastGroup === totalGroups
				? originX + width + CHUNK_BLEED
				: originX + width + halfGap
			: gridWidth + CHUNK_BLEED;
		const clipTop = layout.horizontal
			? -CHUNK_BLEED
			: firstGroup === 0
				? originY - CHUNK_BLEED
				: originY - halfGap;
		const clipBottom = layout.horizontal
			? gridHeight + CHUNK_BLEED
			: lastGroup === totalGroups
				? originY + height + CHUNK_BLEED
				: originY + height + halfGap;

		// Ensure outer edge tiles don't lose bottom shadow inside non-final chunks if cell touches boundary.
		chunks.push({
			key: `${layout.horizontal ? 'h' : 'v'}:${chunkIndex}:${cell}`,
			firstGroup,
			lastGroup,
			originX,
			originY,
			width,
			height,
			clipLeft,
			clipTop,
			clipRight,
			clipBottom,
			start: chunkStart,
			end: chunkEnd
		});
	}

	return chunks;
}

export function drawGridChunk(
	canvas: HTMLCanvasElement,
	chunk: GridChunk,
	layout: TimelineLayout,
	entries: readonly ChunkCellEntry[],
	backdropPaths: readonly { path: Path2D; fill: string }[],
	theme: TimelineTheme,
	dpr: number
): boolean {
	const canvasCssW = chunk.width + CHUNK_BLEED * 2;
	const canvasCssH = chunk.height + CHUNK_BLEED * 2;
	const targetW = Math.max(1, Math.round(canvasCssW * dpr));
	const targetH = Math.max(1, Math.round(canvasCssH * dpr));
	if (canvas.width !== targetW || canvas.height !== targetH) {
		canvas.width = targetW;
		canvas.height = targetH;
	}
	const ctx = canvas.getContext('2d');
	if (!ctx) return false;

	const offsetX = chunk.originX - CHUNK_BLEED;
	const offsetY = chunk.originY - CHUNK_BLEED;
	ctx.setTransform(dpr, 0, 0, dpr, -offsetX * dpr, -offsetY * dpr);
	ctx.clearRect(offsetX, offsetY, canvasCssW, canvasCssH);

	if (backdropPaths.length) {
		ctx.save();
		ctx.beginPath();
		ctx.rect(
			chunk.clipLeft,
			chunk.clipTop,
			chunk.clipRight - chunk.clipLeft,
			chunk.clipBottom - chunk.clipTop
		);
		ctx.clip();
		for (const band of backdropPaths) {
			ctx.fillStyle = band.fill;
			ctx.fill(band.path, 'evenodd');
		}
		ctx.restore();
	}

	const { cell } = layout;
	const radius = Math.min(3, cell * 0.25);
	const pixel = 1 / dpr;
	const halfPx = 0.5 * pixel;
	const strokeW = Math.max(pixel, Math.round(1 * dpr) / dpr);
	const iconSize = cell * 0.67;
	const iconScale = iconSize / 24;
	const reminderSize = Math.max(5, cell * 0.32);
	const reminderScale = reminderSize / 24;
	const accentStroke = rgbCss(theme.accentRgb);
	const dangerStroke = rgbCss(theme.dangerRgb);
	const shadowOuterPast = rgbCss(theme.inkRgb, 0.12);
	const shadowRingPast = rgbCss(theme.inkRgb, 0.05);
	const shadowOuterFuture = rgbCss(theme.inkRgb, 0.08);
	const insetLight = 'rgb(255 255 255 / 0.18)';
	const insetFuture = rgbCss(theme.inkRgb, 0.12);
	let missingSprite = false;

	for (let i = 0; i < entries.length; i++) {
		const entry = entries[i];
		const { x, y, future, isToday, inRange, shadeRgb, iconName, reminderMarked } = entry;
		const baseRgb = shadeRgb ?? theme.gridDayRgb;
		const fillRgb = future ? mixRgb(baseRgb, theme.paperRgb, 0.22) : baseRgb;
		const borderStrength = future ? 0 : isToday ? 0.4 : 0.22;
		const borderRgb = borderStrength > 0 ? mixRgb(theme.inkRgb, baseRgb, borderStrength) : baseRgb;

		// Subtle drop shadow + 0.5px outer ring matching .day-tile / .day.future
		if (future) {
			ctx.fillStyle = shadowOuterFuture;
			ctx.beginPath();
			ctx.roundRect(x, y + 1, cell, cell, radius);
			ctx.fill();
		} else {
			ctx.fillStyle = shadowRingPast;
			ctx.beginPath();
			ctx.roundRect(x - 0.5, y - 0.5, cell + 1, cell + 1, radius + 0.5);
			ctx.fill();

			ctx.fillStyle = shadowOuterPast;
			ctx.beginPath();
			ctx.roundRect(x, y + 1, cell, cell, radius);
			ctx.fill();
		}

		// Tile fill
		ctx.fillStyle = rgbCss(fillRgb);
		ctx.beginPath();
		ctx.roundRect(x, y, cell, cell, radius);
		ctx.fill();

		// Subtle inner top-left highlight / future recessed edge
		ctx.strokeStyle = future ? insetFuture : insetLight;
		ctx.lineWidth = pixel;
		ctx.beginPath();
		ctx.roundRect(x + 1 + halfPx, y + 1 + halfPx, cell - 2 - pixel, cell - 2 - pixel, Math.max(0, radius - 1));
		ctx.stroke();

		// Crisp 1px tile border (inset inside cell x cell)
		ctx.strokeStyle = rgbCss(borderRgb);
		ctx.lineWidth = strokeW;
		ctx.beginPath();
		ctx.roundRect(
			x + strokeW / 2,
			y + strokeW / 2,
			cell - strokeW,
			cell - strokeW,
			Math.max(0, radius - strokeW / 2)
		);
		ctx.stroke();

		// Range mark ring
		if (inRange) {
			ctx.strokeStyle = accentStroke;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.roundRect(x + 1, y + 1, cell - 2, cell - 2, Math.max(0, radius - 0.5));
			ctx.stroke();
		}

		// Icon
		if (iconName) {
			const iconPath = getIconPath(iconName);
			if (!iconPath) {
				missingSprite = true;
			} else {
				const iconRgb = parseCssColorToRgb(
					`color-mix(in oklab, ${rgbCss(baseRgb)} 83%, black)`,
					mixRgb(baseRgb, [0, 0, 0], 0.83)
				);
				ctx.save();
				ctx.translate(x + (cell - iconSize) / 2, y + (cell - iconSize) / 2);
				ctx.scale(iconScale, iconScale);
				ctx.strokeStyle = rgbCss(iconRgb, future ? 0.65 : 1);
				ctx.lineWidth = 2.8;
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.stroke(iconPath);
				ctx.restore();
			}
		}

		// Reminder badge
		if (reminderMarked) {
			const alertPath = getIconPath('circle-alert');
			if (alertPath) {
				ctx.save();
				ctx.translate(x + cell - 1 - reminderSize, y + 1);
				ctx.scale(reminderScale, reminderScale);
				ctx.strokeStyle = dangerStroke;
				ctx.lineWidth = 3;
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.stroke(alertPath);
				ctx.restore();
			}
		}
	}

	return missingSprite;
}
