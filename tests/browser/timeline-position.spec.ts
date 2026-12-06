import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { addDays, eraToday } from '../../src/lib/calendar';
import { clickDay, dayInViewport, expectDayInViewport } from './grid-helpers';

test.use({ timelineDays: 'full' });

async function ready(page: Page) {
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
}

async function position(page: Page) {
	return page
		.locator('#timeline-panel')
		.evaluate((el) => ({ top: el.scrollTop, left: el.scrollLeft }));
}

async function navigate(page: Page, href: string) {
	await page.evaluate((href) => {
		const link = document.createElement('a');
		link.href = href;
		link.textContent = 'Navigate';
		document.body.append(link);
		link.click();
		link.remove();
	}, href);
	await expect(page).toHaveURL(new RegExp(href.replace('?', '\\?') + '$'));
	await ready(page);
}

test('the first visible grid frame is positioned at today, including slow hydration', async ({
	page
}) => {
	await page.addInitScript(() => {
		function sample() {
			const panel = document.getElementById('timeline-panel');
			if (panel && getComputedStyle(panel).visibility === 'visible' && panel.clientHeight) {
				const viewport = panel.getBoundingClientRect();
				const today = panel.querySelector('.day.today')?.getBoundingClientRect();
				panel.dataset.firstFrameShowsToday = String(
					!!today &&
						today.top >= viewport.top &&
						today.bottom <= viewport.bottom &&
						today.left >= viewport.left &&
						today.right <= viewport.right
				);
				return;
			}
			requestAnimationFrame(sample);
		}
		requestAnimationFrame(sample);
	});
	let delayedScripts = 0;
	await page.route('**/*', async (route) => {
		if (route.request().resourceType() === 'script') {
			delayedScripts++;
			await new Promise((resolve) => setTimeout(resolve, 150));
		}
		await route.continue();
	});
	await page.goto('/');
	await ready(page);
	expect(delayedScripts).toBeGreaterThan(0);
	await expect(page.locator('#timeline-panel')).toHaveAttribute(
		'data-first-frame-shows-today',
		'true'
	);
});

test('switching from Grid to Eras keeps the timeline visible and starts at today', async ({
	page
}) => {
	await page.goto('/');
	await ready(page);
	await page.evaluate(() => {
		const originalDay = document.querySelector('.vertical-days .day.today');
		const main = document.querySelector('main')!;
		let showedBlank = false;
		requestAnimationFrame(function sample() {
			const panel = document.getElementById('timeline-panel');
			if (!panel || getComputedStyle(panel).visibility !== 'visible') showedBlank = true;
			if (
				panel?.classList.contains('horizontal') &&
				getComputedStyle(panel).visibility === 'visible'
			) {
				const bounds = panel.getBoundingClientRect();
				const day = panel.querySelector('.day.today');
				const today = day?.getBoundingClientRect();
				main.dataset.eraTransition = String(
					!showedBlank &&
						day === originalDay &&
						!!today &&
						today.left >= bounds.left &&
						today.right <= bounds.right
				);
				return;
			}
			requestAnimationFrame(sample);
		});
	});
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await expect(page).toHaveURL('/eras');
	await expect(page.getByRole('main')).toHaveAttribute('data-era-transition', 'true');
});

test('grid and weekdays retain their positions across tabs and reloads', async ({ page }) => {
	await page.goto('/');
	await ready(page);
	const selected = addDays(eraToday(), -1);
	await clickDay(page, selected);
	await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
	const zoom = page.getByRole('button', { name: 'Reset zoom to 100%' });
	await page.locator('#timeline-panel').evaluate((el) => {
		el.scrollTop += 230;
	});
	const grid = await position(page);
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	await expect(page.locator('#timeline-panel')).toHaveCount(0);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await ready(page);
	expect(await position(page)).toEqual(grid);
	await expect(page.locator('#day-' + selected)).toHaveAttribute('aria-pressed', 'true');
	await expect(zoom).toHaveText('125%');
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await ready(page);
	await page.locator('#timeline-panel').evaluate((el) => {
		el.scrollLeft += 270;
	});
	const weekdays = await position(page);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await ready(page);
	expect(await position(page)).toEqual(grid);
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await ready(page);
	expect(await position(page)).toEqual(weekdays);
	await page.reload();
	await ready(page);
	expect(await position(page)).toEqual(weekdays);
});

test('resizing and reloading with a different width preserves the visible date', async ({
	page
}) => {
	await page.goto('/');
	await ready(page);
	const anchorDate = await page.locator('#timeline-panel').evaluate(async (panel) => {
		panel.scrollTop -= 760;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		const bounds = panel.getBoundingClientRect();
		const center = bounds.top + bounds.height / 2;
		const grid = panel.querySelector('.vertical-days') as HTMLElement;
		const gridTop = grid.getBoundingClientRect().top;
		const first = grid.dataset.first!;
		const cols = Number(grid.dataset.cols);
		const pitch = Number(grid.dataset.pitch);
		const count = Number(grid.dataset.count);
		const row = Math.max(0, Math.floor((center - gridTop) / pitch));
		const index = Math.min(count - 1, row * cols);
		const base = Date.UTC(
			Number(first.slice(0, 4)),
			Number(first.slice(5, 7)) - 1,
			Number(first.slice(8, 10))
		);
		return new Date(base + index * 86_400_000).toISOString().slice(0, 10);
	});
	await expectDayInViewport(page, anchorDate);
	await expect.poll(() => dayInViewport(page, eraToday())).toBe(false);
	await page.setViewportSize({ width: 1000, height: 650 });
	await expectDayInViewport(page, anchorDate);
	await page.reload();
	await ready(page);
	await expectDayInViewport(page, anchorDate);
});

test('back and forward restore each history entry instead of the latest stored position', async ({
	page
}) => {
	await page.goto('/?visit=one');
	await ready(page);
	await page.locator('#timeline-panel').evaluate((el) => {
		el.scrollTop += 180;
	});
	const first = await position(page);
	await navigate(page, '/?visit=two');
	await page.locator('#timeline-panel').evaluate((el) => {
		el.scrollTop += 310;
	});
	const second = await position(page);
	await page.goBack();
	await expect(page).toHaveURL(/visit=one$/);
	await ready(page);
	expect(await position(page)).toEqual(first);
	await page.goForward();
	await expect(page).toHaveURL(/visit=two$/);
	await ready(page);
	expect(await position(page)).toEqual(second);
});

test('history restores an unmounted calendar without losing its saved position', async ({
	page
}) => {
	await page.goto('/?visit=hidden');
	await ready(page);
	await page.locator('#timeline-panel').evaluate((el) => {
		el.scrollTop += 200;
	});
	const grid = await position(page);
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	await expect(page).toHaveURL(/\/today$/);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await ready(page);
	await page.getByRole('button', { name: 'Next ten years', exact: true }).click();
	await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
	await page.goBack();
	await expect(page).toHaveURL(/\/today$/);
	await ready(page);
	await expect(page.getByRole('tab', { name: 'Today', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await ready(page);
	expect(await position(page)).toEqual(grid);
});

test('today remains reachable after zooming and browsing decades', async ({ page }) => {
	await page.goto('/');
	await ready(page);
	await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
	await page.getByRole('button', { name: 'Next ten years', exact: true }).click();
	await page.getByRole('button', { name: 'Today', exact: true }).click();
	await expectDayInViewport(page, eraToday());
	await page.reload();
	await ready(page);
	await expectDayInViewport(page, eraToday());
});

test('initial positioning still works when browser storage is unavailable', async ({ page }) => {
	await page.addInitScript(() => {
		Storage.prototype.getItem = () => {
			throw new Error('Storage unavailable');
		};
		Storage.prototype.setItem = () => {
			throw new Error('Storage unavailable');
		};
	});
	await page.goto('/');
	await ready(page);
	await expectDayInViewport(page, eraToday());
	expect(await page.locator('.vertical-days canvas.grid-chunk').count()).toBeLessThan(20);
});

test('keyboard navigation mounts and focuses a day outside the visible weeks', async ({ page }) => {
	const year = eraToday().slice(0, 4);
	await page.goto(`/eras?day=${year}-12-31`);
	await ready(page);
	const start = page.locator(`#day-${year}-01-01`);
	await expect(start).toHaveCount(0);
	await page.locator(`#day-${year}-12-31`).press('Home');
	await expect(start).toBeFocused();
	await expect(start).toBeInViewport();
	await expect(start).toHaveAttribute('aria-pressed', 'true');
});

test('active wheel scrolling keeps visible grid rows and week columns mounted', async ({ page }) => {
	for (const { url, selector, horizontal } of [
		{ url: '/', selector: '.vertical-days', horizontal: false },
		{ url: '/eras', selector: '.horizontal-days', horizontal: true }
	]) {
		await page.goto(url);
		await ready(page);
		const box = await page.locator('#timeline-panel').boundingBox();
		expect(box).not.toBeNull();
		await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);

		await page.evaluate((isHoriz) => {
			const panel = document.getElementById('timeline-panel')!;
			const grid = panel.querySelector(isHoriz ? '.horizontal-days' : '.vertical-days')!;
			(window as unknown as { __missingFrames: number }).__missingFrames = 0;
			panel.addEventListener(
				'scroll',
				() => {
					const vp = panel.getBoundingClientRect();
					const startEdge = isHoriz ? vp.left : vp.top;
					const endEdge = isHoriz ? vp.right : vp.bottom;
					const chunks = Array.from(grid.querySelectorAll<HTMLCanvasElement>('canvas.grid-chunk'))
						.filter((canvas) => canvas.width > 0 && canvas.height > 0)
						.map((canvas) => {
							const rect = canvas.getBoundingClientRect();
							return isHoriz ? [rect.left + 6, rect.right - 6] : [rect.top + 6, rect.bottom - 6];
						})
						.filter(([a, b]) => b > startEdge && a < endEdge)
						.sort((a, b) => a[0] - b[0]);
					let cursor = startEdge;
					for (const [a, b] of chunks) {
						if (a > cursor + 12) break;
						cursor = Math.max(cursor, b);
					}
					if (cursor < endEdge - 12) {
						(window as unknown as { __missingFrames: number }).__missingFrames++;
					}
				},
				true
			);
		}, horizontal);

		for (let i = 0; i < 6; i++) {
			await page.mouse.wheel(horizontal ? -200 : 0, horizontal ? 0 : -200);
			await page.waitForTimeout(20);
		}
		await page.waitForTimeout(100);
		const missing = await page.evaluate(
			() => (window as unknown as { __missingFrames: number }).__missingFrames
		);
		expect(missing, `missing frames on ${url} (${selector})`).toBe(0);
	}
});
