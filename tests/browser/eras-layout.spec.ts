import { addDays, asDate } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';

const extendedTimelineTest = test.extend({ timelineDays: 300 });

extendedTimelineTest('the Eras scrollbar stays in sync with the timeline', async ({ page }) => {
	await gotoReady(page, '/eras');
	const viewport = page.locator('#timeline-panel');
	const scrollbar = page.getByRole('slider', { name: 'Scroll timeline horizontally' });
	const periodControl = page.getByRole('group', { name: 'Timeline view', exact: true });
	const maximum = () => viewport.evaluate((panel) => panel.scrollWidth - panel.clientWidth);
	const position = () => viewport.evaluate((panel) => panel.scrollLeft);
	const expectSynced = () =>
		expect
			.poll(() =>
				scrollbar.evaluate((input: HTMLInputElement) => {
					const panel = document.getElementById(input.getAttribute('aria-controls')!)!;
					return [
						Number(input.max) - (panel.scrollWidth - panel.clientWidth),
						input.valueAsNumber - panel.scrollLeft
					];
				})
			)
			.toEqual([0, 0]);

	await expect(scrollbar).toBeVisible();
	const track = (await scrollbar.boundingBox())!;
	const panel = (await viewport.boundingBox())!;
	expect(track.x).toBe(panel.x);
	expect(track.width).toBe(panel.width);
	expect(track.y + track.height).toBeLessThanOrEqual((await periodControl.boundingBox())!.y);
	await expectSynced();

	await scrollbar.press('End');
	const weekMaximum = await maximum();
	expect(await position()).toBe(weekMaximum);
	const thumbWidth = Math.max(24, (track.width * panel.width) / (panel.width + weekMaximum));
	const y = track.y + track.height / 2;
	const x = track.x + track.width - thumbWidth / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - (2 * (track.width - thumbWidth)) / 3, y, { steps: 4 });
	await page.mouse.up();
	expect(await position()).toBeLessThan(weekMaximum / 2);
	expect(await position()).toBeGreaterThan(0);
	await expectSynced();

	await viewport.evaluate((panel) => {
		panel.scrollLeft = 0;
	});
	await expect(scrollbar).toHaveValue('0');
	await scrollbar.press('ArrowRight');
	expect(await position()).toBeGreaterThan(0);

	await page.getByRole('button', { name: 'Day', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Day', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(await maximum()).toBeGreaterThan(weekMaximum);
	await expectSynced();
	await page.setViewportSize({ width: 390, height: 800 });
	await expectSynced();
	const mobileTrack = (await scrollbar.boundingBox())!;
	expect(mobileTrack.y + mobileTrack.height).toBeLessThanOrEqual((await periodControl.boundingBox())!.y);
});

extendedTimelineTest(
	'eras sidebar tabs, statistics popovers, and desktop/mobile timeline layout',
	async ({ page, request }) => {
		const today = await fetchToday(request);
		const newest = addDays(today, -35);
		const marked = addDays(newest, -1);
		const older = addDays(newest, -95);
		await seedData(request, {
			...emptyCalendar(),
			timelineColor: '#406c99',
			eras: [
				{
					id: 'project',
					name: 'Pet Project',
					description: 'Work on the demo',
					archived: false,
					autoMarkedThrough: today,
					palette: 'violet',
					linkedValue: 'hours'
				},
				{
					id: 'winter',
					name: 'Winter Arc',
					description: 'Keep a winter routine',
					archived: false,
					palette: 'teal',
					linkedValue: 'none'
				},
				{
					id: 'study',
					name: 'Study',
					description: '',
					archived: true,
					linkedValue: 'boolean'
				}
			],
			eraDays: {
				[newest]: { project: { values: { hours: 0 } } },
				[marked]: { project: { marked: true }, winter: { marked: true } },
				[older]: {
					project: { marked: true, values: { hours: 95 } },
					winter: { marked: true },
					study: { values: { boolean: true } }
				},
				[addDays(older, 1)]: { study: { values: { boolean: false } } }
			}
		});
		await gotoReady(page, '/eras');
		const grid = page.getByRole('group', { name: 'Days aligned by weekday' });
		await expect(grid.getByRole('button')).toHaveCount(300);
		const square = (date: string) => grid.locator('#day-' + date);
		const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
		const dayTab = sidebar.getByRole('tab', { name: 'Selected day' });
		const stackTab = sidebar.getByRole('tab', { name: 'Eras stack' });
		const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
		const day = page.getByRole('complementary', { name: 'Selected day' });
		const selector = page.getByRole('navigation', { name: 'Hours chart sources' });
		await expect(dayTab).toHaveAttribute('aria-selected', 'true');
		await expect(day).toBeVisible();
		await expect(drawer).toBeHidden();
		await expect(selector).toBeVisible();
		await dayTab.press('ArrowRight');
		await expect(stackTab).toBeFocused();
		await expect(drawer).toBeVisible();
		await expect(day).toBeHidden();

		const cards = drawer.getByRole('article');
		const tags = drawer.getByRole('tablist', { name: 'Select era' });
		const projectTag = tags.getByRole('tab', { name: 'Pet Project', exact: true });
		const winterTag = tags.getByRole('tab', { name: 'Winter Arc', exact: true });
		const studyTag = tags.getByRole('tab', { name: 'Study', exact: true });
		const projectCard = drawer.getByRole('article', { name: 'Pet Project' });
		const winterCard = drawer.getByRole('article', { name: 'Winter Arc' });
		const studyCard = drawer.getByRole('article', { name: 'Study' });
		await expect(tags.getByRole('tab')).toHaveText(['Pet Project', 'Winter Arc', 'Study']);
		await expect(cards).toHaveCount(1);
		await expect(projectTag).toHaveAttribute('aria-selected', 'true');
		await expect(studyCard).toBeHidden();
		await projectTag.press('ArrowRight');
		await expect(winterTag).toHaveAttribute('aria-selected', 'true');
		await expect(winterCard.getByText('Keep a winter routine')).toBeVisible();
		await expect(projectCard).toHaveCount(0);
		await studyTag.click();
		await expect(cards).toHaveCount(1);
		await expect(studyCard.getByTitle('Days on / days logged').locator('dd')).toHaveText('1 / 2');
		const studyDays = studyCard.getByRole('list', { name: 'Linked days' });
		await expect(studyDays.getByRole('link', { name: /· On$/ })).toHaveCSS(
			'background-color',
			'rgb(154, 187, 139)'
		);
		await expect(studyDays.getByRole('link', { name: /· Off$/ })).toHaveCSS(
			'background-color',
			'rgb(231, 239, 228)'
		);
		await expect(studyCard.getByRole('button', { name: 'Restore', exact: true })).toBeVisible();
		await projectTag.click();
		const timeStats = projectCard.locator('.era-stats');
		await expect(timeStats.locator('dd')).toHaveText(['1h 35m', '0h 32m', '0h 48m']);
		await expect(timeStats.locator('svg')).toHaveCount(3);
		await expect(timeStats.getByTitle('Average per linked day')).toBeVisible();
		await expect(timeStats.getByTitle('Average per logged day')).toBeVisible();
		const loggedStat = timeStats.getByRole('button', { name: /Average per logged day/ });
		await loggedStat.focus();
		await expect(timeStats.getByText('Average across 2 logged days')).toBeVisible();
		await loggedStat.press('Escape');
		await expect(timeStats.getByText('Average across 2 logged days')).toBeHidden();
		const span = new Intl.DateTimeFormat('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		}).formatRange(asDate(older), asDate(newest));
		await expect(projectCard.getByText(span, { exact: true })).toHaveCount(0);
		await expect(projectCard.getByText('Work on the demo')).toBeVisible();
		await expect(winterCard).toHaveCount(0);
		const projectBounds = (await projectCard.boundingBox())!;
		const tagsBounds = (await tags.boundingBox())!;
		expect(projectBounds.y).toBeGreaterThan(tagsBounds.y + tagsBounds.height);

		const timeline = page.locator('#timeline-panel');
		const year = timeline.locator('.horizontal-years h2').first();
		const month = timeline.locator('.horizontal-month-marker time').nth(1);
		const dayPreview = page.getByRole('group', { name: 'Day preview' });
		const markRange = page.getByRole('button', { name: 'Mark range', exact: true });
		const period = page.getByRole('group', { name: 'Timeline view', exact: true });
		const viewport = (await timeline.boundingBox())!;
		const yearBounds = (await year.boundingBox())!;
		const monthBounds = (await month.boundingBox())!;
		const daysBounds = (await grid.boundingBox())!;
		const sidebarBounds = (await sidebar.boundingBox())!;
		const previewBounds = (await dayPreview.boundingBox())!;
		const markBounds = (await markRange.boundingBox())!;
		const periodBounds = (await period.boundingBox())!;
		expect(viewport.x).toBeGreaterThan(0);
		expect(viewport.x + viewport.width).toBeLessThan(sidebarBounds.x);
		expect(markBounds.x).toBeCloseTo(viewport.x);
		expect(markBounds.x + markBounds.width).toBeLessThan(periodBounds.x);
		expect(periodBounds.x + periodBounds.width).toBeLessThan(previewBounds.x);
		await expect(markRange.locator('svg')).toBeVisible();
		await expect(markRange).toHaveText('');
		expect(previewBounds.x + previewBounds.width).toBeCloseTo(viewport.x + viewport.width);
		expect(markBounds.y + markBounds.height / 2).toBeCloseTo(
			periodBounds.y + periodBounds.height / 2
		);
		expect(yearBounds.y).toBeGreaterThanOrEqual(periodBounds.y + periodBounds.height);
		expect(Math.abs(monthBounds.y - yearBounds.y)).toBeLessThan(2);
		expect(yearBounds.y + yearBounds.height).toBeLessThanOrEqual(daysBounds.y);
		await expect(year).toHaveCSS('font-size', '9px');
		await expect(month).toHaveCSS('font-size', '8px');
		await expect(year).toHaveCSS('opacity', '0.63');
		await expect(timeline.locator('.horizontal-years')).toHaveCSS(
			'background-image',
			/^repeating-linear-gradient/
		);
		await expect(timeline.locator('.horizontal-years')).toHaveCSS('background-size', '100% 5px');
		await expect(timeline.locator('.horizontal-month-marker time[datetime$="-01"]')).toHaveCount(0);
		const monthDate = (await month.getAttribute('datetime')) + '-01';
		const firstDay = (await square(monthDate).boundingBox())!;
		expect(
			Math.abs(monthBounds.x + monthBounds.width / 2 - firstDay.x - firstDay.width / 2)
		).toBeLessThan(1);
		const headerEdges = await timeline.evaluate((element) => {
			const ruler = element.querySelector('.horizontal-years')!.getBoundingClientRect();
			const calendar = element.querySelector('.horizontal-days')!.getBoundingClientRect();
			return [ruler.left - calendar.left, ruler.right - calendar.right];
		});
		expect(headerEdges).toEqual([0, 0]);
		const weekdayGutterCoversMonth = await month.evaluate((label) => {
			const scroller = label.closest('#timeline-panel')!;
			const start = scroller.scrollLeft;
			const { left } = scroller.getBoundingClientRect();
			const target = label.getBoundingClientRect();
			scroller.scrollLeft += target.left + target.width / 2 - left - 18;
			const { x, y, width, height } = label.getBoundingClientRect();
			const covered = document
				.elementFromPoint(x + width / 2, y + height / 2)
				?.matches('.weekday-labels');
			scroller.scrollLeft = start;
			return covered;
		});
		expect(weekdayGutterCoversMonth).toBe(true);

		await page.setViewportSize({ width: 390, height: 800 });
		const mobileGrid = (await timeline.boundingBox())!;
		expect((await sidebar.boundingBox())!.y).toBeGreaterThanOrEqual(
			mobileGrid.y + mobileGrid.height
		);
		await expect(selector.getByRole('button')).toHaveCount(1);
		const mobileMark = (await markRange.boundingBox())!;
		const mobilePeriod = (await period.boundingBox())!;
		const mobilePreview = (await dayPreview.boundingBox())!;
		expect(mobileMark.x + mobileMark.width).toBeLessThan(mobilePeriod.x);
		expect(mobilePeriod.x + mobilePeriod.width).toBeLessThan(mobilePreview.x);
		expect(mobileMark.y + mobileMark.height / 2).toBeCloseTo(
			mobilePeriod.y + mobilePeriod.height / 2
		);
		await selector.locator('button[aria-expanded]').click();
		const filterBounds = (await page.getByRole('group', { name: 'Visible hour sources' }).boundingBox())!;
		expect(filterBounds.x + filterBounds.width).toBeLessThanOrEqual(390);
	}
);
