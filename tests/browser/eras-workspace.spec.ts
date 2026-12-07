import { addDays, formatDate, yearOf } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { VIEW_STORAGE_KEY, type SavedView } from '../../src/lib/view-state';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';
import { clickDay, hoverDay, sampleDayColor } from './grid-helpers';

const extendedTimelineTest = test.extend({ timelineDays: 300 });
const fullTimelineTest = test.extend({ timelineDays: 'full' });

test('the range date picker supports keyboard selection and returns focus to its trigger', async ({
	page,
	request
}) => {
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }]
	});
	await gotoReady(page, '/eras');
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	const card = page.getByRole('article', { name: 'Project' });
	await card.getByRole('button', { name: 'Mark date range' }).click();
	const from = card.getByRole('textbox', { name: 'From', exact: true });
	await from.fill('2026-06-15');
	const trigger = card.getByRole('button', { name: 'Choose from' });
	await trigger.press('Enter');
	const picker = page.getByRole('dialog', { name: 'Choose from' });
	const initialDay = picker.getByRole('button', { name: formatDate('2026-06-15') });
	const nextDay = picker.getByRole('button', { name: formatDate('2026-06-16') });
	await expect(initialDay).toBeFocused();
	const sidebarBox = (await page
		.getByRole('complementary', { name: 'Timeline sidebar' })
		.boundingBox())!;
	const pickerBox = (await picker.boundingBox())!;
	const prevBox = (await picker.getByRole('button', { name: 'Previous month' }).boundingBox())!;
	expect(pickerBox.x).toBeGreaterThanOrEqual(sidebarBox.x);
	expect(pickerBox.x + pickerBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	expect(prevBox.x).toBeGreaterThanOrEqual(pickerBox.x);
	await page.keyboard.press('ArrowRight');
	await expect(nextDay).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(from).toHaveValue('2026-06-16');
	await expect(picker).toBeHidden();
	await expect(trigger).toBeFocused();
});

test('the range date picker stays unclipped inside narrow viewports', async ({ page, request }) => {
	await page.setViewportSize({ width: 375, height: 667 });
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }]
	});
	await gotoReady(page, '/eras');
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	const card = page.getByRole('article', { name: 'Project' });
	await card.getByRole('button', { name: 'Mark date range' }).click();
	await card.getByRole('button', { name: 'Choose from' }).click();
	const picker = page.getByRole('dialog', { name: 'Choose from' });
	const prevButton = picker.getByRole('button', { name: 'Previous month' });
	await expect(prevButton).toBeVisible();
	const pickerBox = (await picker.boundingBox())!;
	const prevBox = (await prevButton.boundingBox())!;
	expect(pickerBox.x).toBeGreaterThanOrEqual(0);
	expect(pickerBox.x + pickerBox.width).toBeLessThanOrEqual(375);
	expect(prevBox.x).toBeGreaterThanOrEqual(pickerBox.x);
	await prevButton.click();
});

test('grid range marking can be undone and desktop sidebar width is remembered', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [first, middle, last] = [-2, -1, 0].map((offset) => addDays(today, offset));
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }
		],
		eraDays: { [middle]: { project: { marked: true } } }
	});
	await gotoReady(page, '/eras');
	const square = (day: string) => page.locator('#day-' + day);
	await clickDay(page, first, ['Shift']);
	await clickDay(page, last, ['Shift']);
	for (const d of [first, middle, last]) {
		await expect.poll(() => sampleDayColor(page, d, 1, 12)).toBe('rgb(35, 105, 91)');
	}
	const range = page.getByRole('group', { name: 'Mark grid date range' });
	await range.getByRole('button', { name: 'Mark days', exact: true }).click();
	await expect(square(last)).toHaveAccessibleName(/Project$/);
	await clickDay(page, first);
	await expect(square(first)).toHaveAccessibleName(/Project$/);
	await expect
		.poll(async () =>
			Object.keys((await (await request.get('/api/eras/project')).json()).days).sort()
		)
		.toEqual([first, middle, last]);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(square(first)).not.toHaveAccessibleName(/Project/);
	await clickDay(page, middle);
	await expect(square(middle)).toHaveAccessibleName(/Project$/);
	await expect
		.poll(async () => Object.keys((await (await request.get('/api/eras/project')).json()).days))
		.toEqual([middle]);
	await page.getByRole('button', { name: 'Mark range' }).click();
	await clickDay(page, last);
	await clickDay(page, first);
	for (const d of [first, middle, last]) {
		await expect.poll(() => sampleDayColor(page, d, 1, 12)).toBe('rgb(35, 105, 91)');
	}
	await range.getByRole('button', { name: 'Unmark days' }).click();
	await clickDay(page, middle);
	await expect(square(middle)).not.toHaveAccessibleName(/Project/);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(square(middle)).toHaveAccessibleName(/Project$/);

	const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
	const resize = page.getByRole('separator', { name: 'Resize timeline sidebar' });
	const width = (await sidebar.boundingBox())!.width;
	const grip = (await resize.boundingBox())!;
	await page.mouse.move(grip.x + grip.width / 2, grip.y + 40);
	await page.mouse.down();
	await page.mouse.move(grip.x - 36, grip.y + 40);
	await page.mouse.up();
	const dragged = (await sidebar.boundingBox())!.width;
	expect(dragged).toBeGreaterThan(width);
	await resize.press('ArrowLeft');
	const resized = (await sidebar.boundingBox())!.width;
	expect(resized).toBeGreaterThan(dragged);
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	expect((await sidebar.boundingBox())!.width).toBeCloseTo(resized);
});

test('active eras move to the front of the tags and selection survives reload', async ({
	page,
	request
}) => {
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'first', name: 'First era', description: '', archived: false, linkedValue: 'none' },
			{ id: 'second', name: 'Second era', description: '', archived: false, linkedValue: 'none' }
		]
	});
	await gotoReady(page, '/eras');
	const stackTab = page.getByRole('tab', { name: 'Eras stack' });
	await stackTab.click();
	const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
	const tags = drawer.getByRole('tablist', { name: 'Select era' });
	const second = tags.getByRole('tab', { name: 'Second era', exact: true });
	const titles = drawer.getByRole('article').getByRole('heading', { level: 2 });
	const active = drawer
		.getByRole('article', { name: 'Second era' })
		.getByRole('checkbox', { name: 'Active' });
	await expect(tags.getByRole('tab')).toHaveText(['First era', 'Second era']);
	await expect(titles).toHaveText(['First era']);
	await second.click();
	await active.check();
	await expect(tags.getByRole('tab')).toHaveText(['Second era', 'First era']);
	await expect(titles).toHaveText(['Second era']);
	await expect
		.poll(async () => (await (await request.get('/api/eras/second')).json()).autoMarkedThrough)
		.toMatch(/^\d{4}-\d{2}-\d{2}$/);
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await stackTab.click();
	await expect(second).toHaveAttribute('aria-selected', 'true');
	await expect(active).toBeChecked();
	await expect(drawer.getByText('Auto-marks daily')).toHaveCount(0);
	await drawer.getByRole('button', { name: 'Mark today', exact: true }).click();
	await expect(drawer.getByRole('button', { name: 'Mark today', exact: true })).toHaveCount(0);
	await expect(titles).toHaveText(['Second era']);
	await active.uncheck();
	await expect(tags.getByRole('tab')).toHaveText(['First era', 'Second era']);
	await expect(titles).toHaveText(['Second era']);
	await expect
		.poll(async () => (await (await request.get('/api/eras/second')).json()).autoMarkedThrough)
		.toBeUndefined();
});

extendedTimelineTest(
	'on desktop the grid sits left of the sidebar and linked days scroll in the Eras tab',
	async ({ page, request }) => {
		const today = await fetchToday(request);
		const dayCount = 120;
		await seedData(request, {
			...emptyCalendar(),
			eras: [
				{
					id: 'project',
					name: 'Pet Project',
					description: '',
					archived: false,
					linkedValue: 'none'
				}
			],
			eraDays: Object.fromEntries(
				Array.from({ length: dayCount }, (_, offset) => [
					addDays(today, -offset),
					{ project: { marked: true } }
				])
			)
		});
		const view: SavedView = {
			version: 4,
			mode: 'horizontal',
			zoom: 200,
			firstYear: yearOf(today) - 5,
			selected: today,
			position: { day: today, x: -24, y: -24 }
		};
		await page.setViewportSize({ width: 1280, height: 540 });
		await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
			key: VIEW_STORAGE_KEY,
			view
		});
		await gotoReady(page, '/eras?era=project');
		const timeline = page.locator('#timeline-panel');
		const dimensions = await timeline.evaluate((element) => ({
			verticalOverflow: element.scrollHeight - element.clientHeight,
			horizontalOverflow: element.scrollWidth - element.clientWidth
		}));
		expect(dimensions.verticalOverflow).toBe(0);
		expect(dimensions.horizontalOverflow).toBeGreaterThan(0);
		const selector = timeline.getByRole('navigation', { name: 'Hours chart sources' });
		const selectorHeight = await selector.evaluate((element) => ({
			visible: element.clientHeight,
			content: element.scrollHeight
		}));
		expect(selectorHeight.visible).toBeGreaterThan(0);
		expect(selectorHeight.content).toBe(selectorHeight.visible);
		const editor = page.getByRole('complementary', { name: 'Selected day' });
		const stackTab = page.getByRole('tab', { name: 'Eras stack' });
		const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
		const gridBounds = (await timeline.boundingBox())!;
		const sidebarBounds = (await page
			.getByRole('complementary', { name: 'Timeline sidebar' })
			.boundingBox())!;
		expect(gridBounds.x + gridBounds.width).toBeLessThan(sidebarBounds.x);
		expect(gridBounds.y).toBeGreaterThan(sidebarBounds.y);
		await expect(drawer).toHaveCSS('overflow-y', 'auto');
		await expect(editor).toBeHidden();
		const list = drawer.getByRole('list', { name: 'Linked days' });
		const oldestDate = addDays(today, 1 - dayCount);
		const bottomGap = () =>
			list.evaluate((element) =>
				Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop)
			);
		await expect(list.locator('.history-tile')).toHaveCount(dayCount);
		await expect(list).toHaveCSS('overflow-y', 'auto');
		await expect(list.locator('time').first()).toHaveAttribute('datetime', oldestDate);
		await expect(list.locator('time').last()).toHaveAttribute('datetime', today);
		await expect.poll(bottomGap).toBeLessThan(1);
		const { columns, leftGap, rightGap } = await list.getByRole('list').nth(1).evaluate((grid) => {
			const boxes = [...grid.querySelectorAll('.history-tile')].map((tile) =>
				tile.getBoundingClientRect()
			);
			const firstRow = boxes.filter((box) => box.top === boxes[0].top);
			const { left } = grid.getBoundingClientRect();
			return {
				columns: firstRow.length,
				leftGap: firstRow[0].left - left,
				rightGap: left + grid.clientWidth - firstRow.at(-1)!.right
			};
		});
		expect(columns).toBeGreaterThan(7);
		expect(leftGap).toBeLessThanOrEqual(3);
		expect(rightGap).toBeLessThanOrEqual(3);
		const timelineTop = (await timeline.boundingBox())!.y;
		const dot = drawer.locator('.history-scroll-dot');
		const listBox = (await list.boundingBox())!;
		const cardBox = (await drawer.getByRole('article', { name: 'Pet Project' }).boundingBox())!;
		const dotAtBottom = (await dot.boundingBox())!;
		expect(dotAtBottom.x).toBeGreaterThanOrEqual(listBox.x + listBox.width);
		expect(dotAtBottom.x + dotAtBottom.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
		await list.evaluate((element) => {
			element.scrollTop = 0;
		});
		expect(await bottomGap()).toBeGreaterThan(0);
		await expect.poll(async () => (await dot.boundingBox())!.y).toBeLessThan(dotAtBottom.y);
		expect((await timeline.boundingBox())!.y).toBe(timelineTop);
		const oldest = list.locator(`[data-date="${oldestDate}"]`);
		await oldest.click();
		await expect(oldest).toHaveAttribute('aria-pressed', 'true');
		await expect(page.locator('#day-' + oldestDate)).toBeVisible();
		await expect(stackTab).toHaveAttribute('aria-selected', 'true');
		await page.getByRole('button', { name: 'Open day' }).click();
		await expect(editor.locator('time')).toHaveAttribute('datetime', oldestDate);
		await expect(editor.locator('time')).toBeInViewport();
		await expect(stackTab).toHaveAttribute('aria-selected', 'false');
		await stackTab.click();
		await expect(list.locator('.history-tile')).toHaveCount(dayCount);
	}
);

test('range picking previews hovered spans, works in vertical grid view, and launches from era cards', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [first, middle, last] = [-2, -1, 0].map((offset) => addDays(today, offset));
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'sprint', name: 'Sprint', description: '', archived: false, linkedValue: 'none' }]
	});
	await gotoReady(page, '/');
	const square = (day: string) => page.locator('#day-' + day);
	await page.getByRole('button', { name: 'Mark range', exact: true }).click();
	await clickDay(page, first);
	await hoverDay(page, last);
	for (const d of [first, middle, last]) {
		await expect.poll(() => sampleDayColor(page, d, 1, 12)).toBe('rgb(35, 105, 91)');
	}
	const range = page.getByRole('group', { name: 'Mark grid date range' });
	await expect(range).toContainText('3 days');
	await clickDay(page, last);
	await range.getByRole('button', { name: 'Mark days', exact: true }).click();
	await clickDay(page, middle);
	await expect(square(middle)).toHaveAccessibleName(/Sprint$/);

	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	const card = page.getByRole('article', { name: 'Sprint' });
	await card.getByRole('button', { name: 'Mark date range' }).click();
	await card.getByRole('button', { name: 'Pick on grid', exact: true }).click();
	await expect(page.getByRole('group', { name: 'Mark grid date range' })).toBeVisible();
});

fullTimelineTest(
	'clicking a history day keeps scroll when visible and reveals offscreen days near 20% from the direction edge',
	async ({ page, request }) => {
		const today = await fetchToday(request);
		const anchor = addDays(today, -365);
		const earlier = addDays(anchor, -240);
		const visible = addDays(anchor, 7);
		const later = addDays(anchor, 240);
		const nearToday = addDays(today, -7);
		await seedData(request, {
			...emptyCalendar(),
			eras: [
				{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' }
			],
			eraDays: {
				[earlier]: { project: { marked: true } },
				[visible]: { project: { marked: true } },
				[later]: { project: { marked: true } },
				[nearToday]: { project: { marked: true } },
				[today]: { project: { marked: true } }
			}
		});
		const view: SavedView = {
			version: 4,
			mode: 'horizontal',
			zoom: 200,
			firstYear: yearOf(today) - 5,
			selected: anchor,
			position: { day: anchor, x: 0, y: 0 }
		};
		await page.setViewportSize({ width: 1280, height: 540 });
		await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
			key: VIEW_STORAGE_KEY,
			view
		});
		await gotoReady(page, '/eras');
		await page.getByRole('tab', { name: 'Eras stack' }).click();
		const timeline = page.locator('#timeline-panel');
		const list = page.getByRole('tabpanel', { name: 'Eras stack' }).getByRole('list', {
			name: 'Linked days'
		});
		const scrollPos = () =>
			timeline.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop }));
		const relativeX = (day: string) =>
			page.locator('#day-' + day).evaluate((cell) => {
				const panel = cell.closest('#timeline-panel') as HTMLElement;
				const panelRect = panel.getBoundingClientRect();
				const cellRect = cell.getBoundingClientRect();
				const style = getComputedStyle(panel);
				const leading = parseFloat(style.scrollPaddingLeft) || 0;
				const trailing = panel.clientWidth - (parseFloat(style.scrollPaddingRight) || 0);
				const centerX = cellRect.left - panelRect.left + cellRect.width / 2;
				return (centerX - leading) / (trailing - leading);
			});

		const initialScroll = await scrollPos();
		await list.locator(`[data-date="${visible}"]`).click();
		await expect(page.locator('#day-' + visible)).toHaveAttribute('aria-pressed', 'true');
		expect(await scrollPos()).toEqual(initialScroll);

		await timeline.evaluate((el) => {
			(window as unknown as { __scrollSamples: number[] }).__scrollSamples = [];
			el.addEventListener('scroll', () => {
				(window as unknown as { __scrollSamples: number[] }).__scrollSamples.push(el.scrollLeft);
			});
		});

		await list.locator(`[data-date="${earlier}"]`).click();
		await expect(page.locator('#day-' + earlier)).toHaveAttribute('aria-pressed', 'true');
		await expect
			.poll(async () => {
				const x = await relativeX(earlier);
				return x > 0.15 && x < 0.25;
			})
			.toBe(true);
		const samples = await page.evaluate(
			() => (window as unknown as { __scrollSamples: number[] }).__scrollSamples
		);
		expect(samples.length).toBeGreaterThan(1);

		await list.locator(`[data-date="${later}"]`).click();
		await expect(page.locator('#day-' + later)).toHaveAttribute('aria-pressed', 'true');
		await expect
			.poll(async () => {
				const x = await relativeX(later);
				return x > 0.75 && x < 0.85;
			})
			.toBe(true);

		await list.locator(`[data-date="${nearToday}"]`).click();
		await expect(page.locator('#day-' + nearToday)).toHaveAttribute('aria-pressed', 'true');
		await expect
			.poll(async () => {
				const before = await scrollPos();
				await page.waitForTimeout(80);
				const after = await scrollPos();
				return before.left === after.left && (await relativeX(nearToday)) < 0.7;
			})
			.toBe(true);
		const stickyScroll = await scrollPos();

		await list.locator(`[data-date="${today}"]`).click();
		await expect(page.locator('#day-' + today)).toHaveAttribute('aria-pressed', 'true');
		expect(await scrollPos()).toEqual(stickyScroll);
		const todayX = await relativeX(today);
		expect(todayX).toBeGreaterThanOrEqual(0.6);
		expect(todayX).toBeLessThanOrEqual(0.7);
	}
);
