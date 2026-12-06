import { expect, type Locator, type Page } from '@playwright/test';
import type { DateKey } from '../../src/lib/calendar';

export type GridBox = { x: number; y: number; width: number; height: number };

export function timelineGrid(page: Page): Locator {
	return page.locator('.vertical-days, .horizontal-days');
}

export async function dayBox(page: Page, date: DateKey): Promise<GridBox> {
	const box = await timelineGrid(page).evaluate((grid, target) => {
		const el = grid as HTMLElement;
		const first = el.dataset.first!;
		const count = Number(el.dataset.count);
		const cols = Number(el.dataset.cols);
		const rows = Number(el.dataset.rows);
		const cell = Number(el.dataset.cell);
		const pitch = Number(el.dataset.pitch);
		const padding = Number(el.dataset.padding);
		const horizontal = el.dataset.horizontal === 'true';

		const parseUtc = (d: string) =>
			Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
		const index = Math.round((parseUtc(target) - parseUtc(first)) / 86_400_000);
		if (index < 0 || index >= count) return null;

		const stride = horizontal ? rows : cols;
		const slot = index + padding;
		const group = Math.floor(slot / stride);
		const offset = slot % stride;
		const column = horizontal ? group : offset;
		const row = horizontal ? offset : group;
		const rect = el.getBoundingClientRect();
		return {
			x: rect.left + column * pitch,
			y: rect.top + row * pitch,
			width: cell,
			height: cell
		};
	}, date);
	expect(box, `Day ${date} should be in timeline range`).not.toBeNull();
	return box!;
}

export async function clickDay(
	page: Page,
	date: DateKey,
	modifiers?: ('Alt' | 'Control' | 'Meta' | 'Shift')[]
): Promise<Locator> {
	const box = await dayBox(page, date);
	for (const mod of modifiers ?? []) await page.keyboard.down(mod);
	try {
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	} finally {
		for (const mod of modifiers ?? []) await page.keyboard.up(mod);
	}
	return page.locator('#day-' + date);
}

export async function hoverDay(page: Page, date: DateKey): Promise<void> {
	const box = await dayBox(page, date);
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

export async function dayInViewport(page: Page, date: DateKey): Promise<boolean> {
	const box = await dayBox(page, date);
	const viewport = await page.locator('#timeline-panel').boundingBox();
	if (!viewport) return false;
	return (
		box.x >= viewport.x - 1 &&
		box.x + box.width <= viewport.x + viewport.width + 1 &&
		box.y >= viewport.y - 1 &&
		box.y + box.height <= viewport.y + viewport.height + 1
	);
}

export async function expectDayInViewport(page: Page, date: DateKey): Promise<void> {
	await expect.poll(() => dayInViewport(page, date)).toBe(true);
}

export async function sampleViewportPixel(
	page: Page,
	vpX: number,
	vpY: number
): Promise<string | null> {
	return timelineGrid(page).evaluate(
		(grid, { x, y }) => {
			for (const canvas of grid.querySelectorAll<HTMLCanvasElement>('canvas.grid-chunk')) {
				const rect = canvas.getBoundingClientRect();
				if (x < rect.left + 5 || x >= rect.right - 5 || y < rect.top + 5 || y >= rect.bottom - 5) {
					continue;
				}
				const cx = Math.min(canvas.width - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * canvas.width)));
				const cy = Math.min(canvas.height - 1, Math.max(0, Math.floor(((y - rect.top) / rect.height) * canvas.height)));
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				if (!ctx) continue;
				const [r, g, b, a] = ctx.getImageData(cx, cy, 1, 1).data;
				if (a === 0) continue;
				return `rgb(${r}, ${g}, ${b})`;
			}
			// Fallback: allow outer edge bleed region if pixel lies on edge of grid.
			for (const canvas of grid.querySelectorAll<HTMLCanvasElement>('canvas.grid-chunk')) {
				const rect = canvas.getBoundingClientRect();
				if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) continue;
				const cx = Math.min(canvas.width - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * canvas.width)));
				const cy = Math.min(canvas.height - 1, Math.max(0, Math.floor(((y - rect.top) / rect.height) * canvas.height)));
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				if (!ctx) continue;
				const [r, g, b, a] = ctx.getImageData(cx, cy, 1, 1).data;
				if (a === 0) continue;
				return `rgb(${r}, ${g}, ${b})`;
			}
			return null;
		},
		{ x: vpX, y: vpY }
	);
}

export async function sampleDayColor(
	page: Page,
	date: DateKey,
	dx = 3,
	dy = 3
): Promise<string | null> {
	const box = await dayBox(page, date);
	return sampleViewportPixel(page, box.x + dx, box.y + dy);
}

export async function tileHasNonFillPixels(
	page: Page,
	date: DateKey,
	region: 'center' | 'reminder' = 'center'
): Promise<boolean> {
	const box = await dayBox(page, date);
	const fill = await sampleViewportPixel(page, box.x + 3, box.y + 3);
	return timelineGrid(page).evaluate(
		(grid, { box, fill, region }) => {
			for (const canvas of grid.querySelectorAll<HTMLCanvasElement>('canvas.grid-chunk')) {
				const rect = canvas.getBoundingClientRect();
				const cx0 = box.x + (region === 'reminder' ? box.width - 9 : box.width * 0.25);
				const cy0 = box.y + (region === 'reminder' ? 1 : box.height * 0.25);
				const cx1 = box.x + (region === 'reminder' ? box.width - 2 : box.width * 0.75);
				const cy1 = box.y + (region === 'reminder' ? 9 : box.height * 0.75);
				if (cx0 < rect.left || cx1 >= rect.right || cy0 < rect.top || cy1 >= rect.bottom) continue;
				const ctx = canvas.getContext('2d', { willReadFrequently: true });
				if (!ctx) continue;
				const sx = Math.floor(((cx0 - rect.left) / rect.width) * canvas.width);
				const sy = Math.floor(((cy0 - rect.top) / rect.height) * canvas.height);
				const sw = Math.max(1, Math.ceil(((cx1 - cx0) / rect.width) * canvas.width));
				const sh = Math.max(1, Math.ceil(((cy1 - cy0) / rect.height) * canvas.height));
				const data = ctx.getImageData(sx, sy, sw, sh).data;
				for (let i = 0; i < data.length; i += 4) {
					if (data[i + 3] === 0) continue;
					const rgb = `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`;
					if (rgb !== fill) return true;
				}
			}
			return false;
		},
		{ box, fill, region }
	);
}
