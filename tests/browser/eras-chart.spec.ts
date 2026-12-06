import { addDays, weekdayOffset, yearOf } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { TIMELINE_TRENDS_KEY } from '../../src/lib/timeline-trends';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';

const extendedTimelineTest = test.extend({ timelineDays: 300 });

test('Gantt bars and labels open the matching era in the sidebar', async ({ page, request }) => {
	const today = await fetchToday(request);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'recent', name: 'Recent era', description: '', archived: false, linkedValue: 'none' },
			{ id: 'older', name: 'Older era', description: '', archived: true, linkedValue: 'none' }
		],
		eraDays: {
			[addDays(today, -9)]: { older: { marked: true } },
			[addDays(today, -6)]: { recent: { marked: true }, older: { marked: true } },
			[addDays(today, -2)]: { recent: { marked: true } }
		}
	});
	await gotoReady(page, '/eras');
	const chart = page.getByRole('region', { name: 'Era Gantt chart' });
	const recent = chart.getByRole('button', { name: 'Recent era', exact: true });
	const older = chart.getByRole('button', { name: 'Older era', exact: true });
	const sidebar = page.getByRole('tabpanel', { name: 'Eras stack' });
	const tags = sidebar.getByRole('tablist', { name: 'Select era' });
	const recentTag = tags.getByRole('tab', { name: 'Recent era', exact: true });
	const olderTag = tags.getByRole('tab', { name: 'Older era', exact: true });
	const olderCard = sidebar.getByRole('article', { name: 'Older era', exact: true });
	await expect(sidebar).toBeHidden();

	await recent.locator('.gantt-bar').click();
	await expect(recentTag).toHaveAttribute('aria-selected', 'true');
	await expect(sidebar.getByRole('article', { name: 'Recent era', exact: true })).toBeVisible();
	await older.press('Enter');
	await expect(olderTag).toBeFocused();
	await expect(olderCard.getByRole('button', { name: 'Restore', exact: true })).toBeVisible();
	await expect(sidebar.getByRole('article')).toHaveCount(1);

	await sidebar.getByRole('button', { name: 'New era', exact: true }).click();
	await expect(sidebar.getByRole('heading', { name: 'New era', exact: true })).toBeVisible();
	await older.click();
	await expect(olderCard).toBeVisible();

	await page.setViewportSize({ width: 390, height: 800 });
	await recent.getByText('Recent era', { exact: true }).click();
	await expect(recentTag).toHaveAttribute('aria-selected', 'true');
	await expect(recentTag).toBeInViewport();
	await expect(page.getByRole('button', { name: 'Hours', exact: true })).toBeVisible();
	await expect(page).toHaveURL(/\/eras$/);
});

test('Eras switches between weekly totals and aligned daily values', async ({ page, request }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const today = await fetchToday(request);
	const monday = addDays(today, -weekdayOffset(today) - 7);
	const tuesday = addDays(monday, 1);
	const newYear = `${yearOf(today)}-01-01`;
	const secondOfJanuary = addDays(newYear, 1);
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'hours', palette: 'blue' }],
		eraDays: {
			[monday]: { project: { values: { hours: 60 } } },
			[tuesday]: { project: { values: { hours: 120 } } }
		},
		backdrops: [{ id: 'home', name: 'Home', description: '', archived: false }],
		backdropDays: { [newYear]: 'home', [secondOfJanuary]: 'home' },
		counters: { [monday]: { steps: 2500 }, [tuesday]: { steps: 7000 } }
	});
	await gotoReady(page, `/eras?day=${tuesday}`);
	const view = page.getByRole('group', { name: 'Timeline view', exact: true });
	const week = view.getByRole('button', { name: 'Week', exact: true });
	const day = view.getByRole('button', { name: 'Day', exact: true });
	const weeklyHours = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const weeklySteps = page.getByRole('img', { name: 'Steps weekly trend', exact: true });
	await expect(week).toHaveAttribute('aria-pressed', 'true');
	await expect(weeklyHours.locator('svg > rect[fill="#91b5d9"]')).toHaveCount(1);
	await expect(weeklySteps.locator('svg > rect[fill^="color-mix("]')).toHaveCount(1);

	await day.click();
	await expect(day).toHaveAttribute('aria-pressed', 'true');
	const grid = page.getByRole('group', { name: 'Days in date order', exact: true });
	const first = grid.locator(`#day-${monday}`);
	const second = grid.locator(`#day-${tuesday}`);
	await expect(first).toBeInViewport();
	await expect(second).toBeInViewport();
	await expect(second).toHaveAttribute('aria-pressed', 'true');
	const firstBox = (await first.boundingBox())!;
	const secondBox = (await second.boundingBox())!;
	expect(secondBox.y).toBeCloseTo(firstBox.y);
	expect(secondBox.x - firstBox.x).toBeCloseTo(firstBox.width + 5);
	expect((await grid.boundingBox())!.height).toBeCloseTo(firstBox.height);

	const gantt = page.getByRole('region', { name: 'Era Gantt chart' });
	const eraBar = (await gantt.locator('.gantt-bar').boundingBox())!;
	expect(eraBar.x).toBeCloseTo(firstBox.x);
	expect(eraBar.x + eraBar.width).toBeCloseTo(secondBox.x + secondBox.width);

	const dailyHours = page.getByRole('img', { name: 'Daily hours', exact: true });
	const hoursBars = dailyHours.locator('svg > rect[fill="#91b5d9"]');
	const dailySteps = page.getByRole('img', { name: 'Steps daily trend', exact: true });
	const stepBars = dailySteps.locator('svg > rect[fill^="color-mix("]');
	for (const bars of [hoursBars, stepBars]) {
		await expect(bars).toHaveCount(2);
		expect((await bars.first().boundingBox())!.x).toBeCloseTo(firstBox.x);
		expect((await bars.last().boundingBox())!.x).toBeCloseTo(secondBox.x);
	}
	await hoursBars.first().hover();
	await expect(page.getByRole('tooltip')).toContainText('Project · 1h 00m');
	await stepBars.last().hover();
	await expect(page.getByRole('tooltip')).toContainText('7,000');

	await second.press('ArrowLeft');
	await expect(first).toBeFocused();
	await expect(first).toHaveAttribute('aria-pressed', 'true');
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(day).toHaveAttribute('aria-pressed', 'true');
	await expect(dailyHours).toBeVisible();
	await page.setViewportSize({ width: 390, height: 800 });
	await expect(day).toBeInViewport();
	await week.click();
	await expect(week).toHaveAttribute('aria-pressed', 'true');
	await expect(weeklyHours).toBeVisible();

	await gotoReady(page, `/eras?day=${newYear}`);
	await day.click();
	const ruler = page.locator('.daily-timeline .horizontal-years');
	const january = ruler.locator(`time[datetime="${newYear}"]`);
	const januarySecond = ruler.locator(`time[datetime="${secondOfJanuary}"]`);
	await expect(january).toHaveText('Jan');
	await expect(january).toBeInViewport();
	await expect(januarySecond).toHaveText('2');
	await expect(ruler.locator('h2')).toHaveCount(0);
	const labelBounds = (await january.boundingBox())!;
	expect(labelBounds.y).toBeCloseTo((await januarySecond.boundingBox())!.y);
	const shading = (await grid.locator('.backdrop-layer path').first().boundingBox())!;
	expect(shading.y - (labelBounds.y + labelBounds.height)).toBeGreaterThanOrEqual(2);
});

extendedTimelineTest('the era Gantt chart aligns bars, end labels, and the shared chart cutoff', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const monday = addDays(today, -weekdayOffset(today) - 7);
	const tuesday = addDays(monday, 1);
	const thursday = addDays(monday, 3);
	const friday = addDays(monday, 4);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'old', name: 'Older era', description: '', archived: true, linkedValue: 'none' },
			{ id: 'empty', name: 'Empty era', description: '', archived: false, linkedValue: 'none' },
			{ id: 'recent', name: 'Recent era', description: '', archived: false, linkedValue: 'hours', palette: 'blue' },
			{ id: 'active', name: 'Active era', description: '', archived: false, linkedValue: 'none', autoMarkedThrough: today }
		],
		backdrops: [{ id: 'home', name: 'Home', description: '', archived: false }],
		backdropDays: Object.fromEntries(
			Array.from({ length: 7 }, (_, day) => [addDays(monday, day), 'home'])
		),
		counters: { [monday]: { weight: 72 } },
		eraDays: {
			[addDays(monday, -14)]: { old: { marked: true } },
			[addDays(monday, -10)]: { old: { marked: true } },
			[monday]: { recent: { values: { hours: 30 } } },
			[tuesday]: { active: { marked: true } },
			[thursday]: { recent: { marked: true } }
		}
	});
	await gotoReady(page, '/eras');
	const chart = page.getByRole('region', { name: 'Era Gantt chart' });
	const grid = page.getByRole('group', { name: 'Days aligned by weekday' });
	const hours = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const trend = page.getByRole('img', { name: 'Weight weekly trend', exact: true });
	await expect(chart.getByRole('listitem')).toHaveText(['Active era', 'Recent era', 'Older era']);
	await expect(page.locator('.weekday-labels')).toHaveCSS('width', '24px');
	const gridBounds = (await grid.boundingBox())!;
	const chartBounds = (await chart.boundingBox())!;
	expect(chartBounds.x).toBeCloseTo(gridBounds.x, 0);
	expect(chartBounds.y).toBeGreaterThan(gridBounds.y + gridBounds.height);
	const hoursBounds = (await hours.boundingBox())!;
	expect(hoursBounds.x).toBeCloseTo(gridBounds.x, 0);
	expect((await trend.boundingBox())!.x).toBeCloseTo(gridBounds.x, 0);
	expect(hoursBounds.y).toBeGreaterThan(chartBounds.y + chartBounds.height);
	const mondayTile = (await grid.locator('#day-' + monday).boundingBox())!;
	const row = chart.getByRole('listitem', { name: /^Recent era/ });
	const bar = (await row.locator('.gantt-bar').boundingBox())!;
	const label = (await row.getByText('Recent era', { exact: true }).boundingBox())!;
	expect(bar.x).toBeCloseTo(mondayTile.x, 0);
	expect(label.x - (bar.x + bar.width)).toBeCloseTo(5, 0);
	expect(label.y + label.height / 2).toBeCloseTo(bar.y + bar.height / 2, 0);
	await expect(chart.getByRole('listitem', { name: /^Active era · Active/ })).toHaveCount(1);
	await expect(grid.locator('#day-' + friday)).not.toHaveAccessibleName(/Recent era|Active era/);

	await expect(grid.locator('.backdrop-layer path')).toHaveCount(1);

	await page.setViewportSize({ width: 390, height: 800 });
	const gutter = await row.locator('.gantt-bar').evaluate((bar) => {
		const scroller = bar.closest('#timeline-panel')!;
		const weekdays = scroller.querySelector('.weekday-labels')!;
		const barBounds = bar.getBoundingClientRect();
		scroller.scrollLeft +=
			barBounds.left + barBounds.width / 2 - weekdays.getBoundingClientRect().right;

		const weekdayBounds = weekdays.getBoundingClientRect();
		const barY = barBounds.top + barBounds.height / 2;
		const cutoff = weekdayBounds.right;
		const labelLeft = (selector: string) => {
			const label = document.createRange();
			label.selectNodeContents(scroller.querySelector(selector)!);
			return label.getBoundingClientRect().left;
		};
		return {
			axisEdges: [...scroller.querySelectorAll('.timeline-axis')].map(
				(axis) => axis.getBoundingClientRect().right - cutoff
			),
			bottomOfWeekdaysCovered:
				document.elementFromPoint(cutoff - 1, weekdayBounds.bottom + 1) === weekdays,
			barCovered: document.elementFromPoint(cutoff - 1, barY)?.matches('.gantt-gutter'),
			barVisible: document.elementFromPoint(cutoff + 1, barY) === bar,
			scaleOffset: labelLeft('.trends-scale span') - labelLeft('.hours-scale span')
		};
	});
	expect(gutter).toEqual({
		axisEdges: [0, 0, 0, 0],
		bottomOfWeekdaysCovered: true,
		barCovered: true,
		barVisible: true,
		scaleOffset: 0
	});

	const filter = page.getByRole('navigation', { name: 'Hours chart sources' });
	await filter.locator('button[aria-expanded]').click();
	await page.getByRole('group', { name: 'Visible hour sources' }).getByRole('button', { name: 'Recent era', exact: true }).click();
	await expect(hours).toHaveCount(0);
	await expect(trend).toBeVisible();
	await expect(chart.getByRole('listitem')).toHaveText(['Active era', 'Recent era']);
});

extendedTimelineTest('the era Gantt chart grows as older bars enter the visible dates', async ({
	page,
	request
}) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	const today = await fetchToday(request);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'old', name: 'Older era', description: '', archived: true, linkedValue: 'none' },
			{ id: 'recent', name: 'Recent era', description: '', archived: false, linkedValue: 'hours' },
			{
				id: 'ongoing', name: 'Ongoing era', description: '', archived: false,
				linkedValue: 'none', autoMarkedThrough: today
			}
		],
		eraDays: {
			[addDays(today, -72)]: { old: { marked: true } },
			[addDays(today, -60)]: { old: { marked: true } },
			[addDays(today, -32)]: { ongoing: { marked: true } },
			[addDays(today, -13)]: { recent: { values: { hours: 30 } } },
			[addDays(today, -8)]: { recent: { marked: true } }
		}
	});
	await gotoReady(page, '/eras');
	const viewport = page.locator('#timeline-panel');
	const chart = page.getByRole('region', { name: 'Era Gantt chart' });
	const rows = chart.getByRole('listitem');
	await expect(rows).toHaveText(['Ongoing era', 'Recent era']);
	const start = await viewport.evaluate((panel) => panel.scrollLeft);
	const initialHeight = (await chart.boundingBox())!.height;
	const hours = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const hoursY = (await hours.boundingBox())!.y;
	await chart.evaluate((node) => {
		node.addEventListener('introstart', (event) => {
			if ((event.target as Element).matches('.gantt-row')) {
				node.setAttribute('data-row-intro', 'true');
			}
		}, true);
	});
	await viewport.evaluate((panel) => { panel.scrollLeft -= 140; });
	await expect(rows).toHaveText(['Ongoing era', 'Recent era', 'Older era']);
	await expect(chart).toHaveAttribute('data-row-intro', 'true');
	await expect.poll(async () => (await chart.boundingBox())!.height).toBe(initialHeight + 20);
	expect((await hours.boundingBox())!.y).toBeCloseTo(hoursY + 20, 0);
	expect(await viewport.evaluate((panel) => panel.scrollLeft)).toBe(start - 140);

	await viewport.evaluate((panel, left) => { panel.scrollLeft = left; }, start);
	await expect(rows).toHaveText(['Ongoing era', 'Recent era']);
	await expect.poll(async () => (await chart.boundingBox())!.height).toBe(initialHeight);
	await viewport.evaluate((panel) => { panel.scrollLeft = panel.scrollWidth; });
	await expect(chart).toHaveCount(0);
	await expect.poll(async () => (await hours.boundingBox())!.y).toBeLessThan(hoursY);
});

test('weekly bars are present in the first Eras frame', async ({ page, request }) => {
	const today = await fetchToday(request);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{
				id: 'project',
				name: 'Project',
				description: '',
				archived: false,
				linkedValue: 'hours',
				palette: 'blue'
			}
		],
		eraDays: { [today]: { project: { values: { hours: 60 } } } }
	});
	await page.addInitScript(() => {
		requestAnimationFrame(function sample() {
			const panel = document.querySelector('#timeline-panel.horizontal');
			if (panel && getComputedStyle(panel).visibility === 'visible') {
				const bar = panel.querySelector('.hours-plot svg [fill="#91b5d9"]');
				document.querySelector('main')!.dataset.firstFrameHasBars = String(
					!!bar && getComputedStyle(bar).visibility === 'visible'
				);
				return;
			}
			requestAnimationFrame(sample);
		});
	});
	await gotoReady(page, '/');
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await expect(page.getByRole('main')).toHaveAttribute('data-first-frame-has-bars', 'true');
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('data-first-frame-has-bars', 'true');
});

const fullTimelineTest = test.extend({ timelineDays: 'full' });

fullTimelineTest('weekly bars mount only near the visible weeks', async ({ page, request }) => {
	const today = await fetchToday(request);
	const firstDay = `${yearOf(today) - 5}-01-01`;
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{
				id: 'project',
				name: 'Project',
				description: '',
				archived: false,
				linkedValue: 'hours',
				palette: 'blue'
			},
			{
				id: 'training',
				name: 'Training',
				description: '',
				archived: false,
				linkedValue: 'hours',
				palette: 'green'
			}
		],
		eraDays: {
			[firstDay]: { project: { values: { hours: 60 } } },
			[today]: { training: { values: { hours: 60 } } }
		}
	});
	await gotoReady(page, '/eras');
	const chart = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const early = chart.locator('[fill="#91b5d9"]');
	const current = chart.locator('[fill="#9abb8b"]');
	const trigger = page
		.locator('.hours-chart')
		.getByRole('button', { name: 'Hours (2)', exact: true });
	await expect(current).toHaveCount(1);
	await expect(early).toHaveCount(0);
	await expect(trigger).toBeInViewport({ ratio: 1 });
	await page.locator('#timeline-panel').evaluate((panel) => {
		panel.scrollLeft = 0;
	});
	await expect(early).toBeInViewport();
	await expect(current).toHaveCount(0);
	await expect(trigger).toBeInViewport({ ratio: 1 });
});

extendedTimelineTest(
	'weekly era hours stack under their Monday column and follow era filters',
	async ({ page, request }) => {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		const today = await fetchToday(request);
		const currentMonday = addDays(today, -weekdayOffset(today));
		const monday = addDays(currentMonday, -7);
		const tuesday = addDays(monday, 1);
		const wednesday = addDays(monday, 2);
		const previousSunday = addDays(monday, -1);
		await seedData(request, {
			...emptyCalendar(),
			eras: [
				{
					id: 'project',
					name: 'Project',
					description: '',
					archived: false,
					linkedValue: 'hours',
					palette: 'blue'
				},
				{
					id: 'training',
					name: 'Training',
					description: '',
					archived: false,
					linkedValue: 'hours',
					palette: 'green'
				},
				{
					id: 'steps',
					name: 'Steps',
					description: '',
					archived: false,
					linkedValue: 'number',
					palette: 'rose'
				}
			],
			eraDays: {
				[previousSunday]: { project: { values: { hours: 60 } } },
				[monday]: {
					project: { values: { hours: 120 } },
					steps: { values: { number: 5000, hours: 90 } }
				},
				[tuesday]: { project: { values: { hours: 60 } }, training: { values: { hours: 60 } } },
				[wednesday]: { project: { marked: true } },
				[currentMonday]: { project: { values: { hours: 60 } }, training: { values: { hours: 90 } } }
			},
			time: { [monday]: { gym: 30 }, [currentMonday]: { gym: 60 } }
		});
		await gotoReady(page, '/eras');
		const chart = page.getByRole('img', { name: 'Weekly hours', exact: true });
		const project = chart.locator('[fill="#91b5d9"]');
		const training = chart.locator('[fill="#9abb8b"]');
		await expect(project).toHaveCount(3);
		await expect(training).toHaveCount(2);
		const currentStripes = chart.locator('[fill^="url("]');
		await expect(currentStripes).toHaveCount(2);
		await expect(chart.locator('[stroke-dasharray]')).toHaveCount(0);
		expect(await currentStripes.first().boundingBox()).toEqual(await project.last().boundingBox());
		expect(await currentStripes.last().boundingBox()).toEqual(await training.last().boundingBox());
		await expect(chart.locator('[fill="#d69aa8"]')).toHaveCount(0);
		await expect(page.locator('#day-' + wednesday)).toHaveAccessibleName(/Project$/);
		await training.first().scrollIntoViewIfNeeded();

		const day = (await page.locator('#day-' + monday).boundingBox())!;
		const projectBar = (await project.nth(1).boundingBox())!;
		const trainingBar = (await training.first().boundingBox())!;
		expect(trainingBar.x + trainingBar.width / 2).toBeCloseTo(day.x + day.width / 2, 0);
		expect(trainingBar.width).toBeCloseTo(day.width, 0);
		expect(projectBar.y).toBeCloseTo(trainingBar.y + trainingBar.height, 0);
		const barHighlight = page.locator('.hours-week-hover:not([inert])');
		const chartContainer = page.locator('.hours-chart');
		await chartContainer.evaluate((element) => {
			for (const event of ['introstart', 'outrostart']) {
				element.addEventListener(event, () => element.setAttribute('data-' + event, 'true'), true);
			}
		});
		const earlyTile = page.locator('#day-' + wednesday);
		const lateTile = page.locator('#day-' + addDays(wednesday, 7));
		await expect(earlyTile).toHaveCSS('transition-property', 'box-shadow, outline-color, outline-width');
		await expect(earlyTile).toHaveCSS('transition-duration', '0.16s, 0.14s, 0.14s');
		const early = (await earlyTile.boundingBox())!;
		const late = (await lateTile.boundingBox())!;
		const gap = late.x - (early.x + early.width);
		expect(gap).toBeGreaterThan(0);
		const gapY = early.y + early.height / 2;
		const earlySide = early.x + early.width + gap / 4;
		const lateSide = late.x - gap / 4;
		await page.mouse.move(earlySide, gapY);
		await expect(barHighlight).toBeVisible();
		await expect(chartContainer).toHaveAttribute('data-introstart', 'true');
		await expect(page.getByRole('group', { name: 'Day preview' }).locator('time')).toHaveAttribute(
			'datetime',
			wednesday
		);
		const tileHoverHighlight = (await barHighlight.boundingBox())!;
		expect(tileHoverHighlight.x).toBeCloseTo(projectBar.x, 0);
		await page.mouse.click(earlySide, gapY);
		await expect(earlyTile).toHaveAttribute('aria-pressed', 'true');
		await page.mouse.click(lateSide, gapY);
		await expect(lateTile).toHaveAttribute('aria-pressed', 'true');
		await training.first().hover();
		await expect(barHighlight).toBeVisible();
		expect(await barHighlight.boundingBox()).toEqual(tileHoverHighlight);
		await expect(page.locator('.calendar-week-hover')).toHaveCount(0);
		const tooltip = page.getByRole('tooltip');
		const tooltipRows = tooltip.locator('.tooltip-series');
		const highlightedRow = tooltip.locator('.tooltip-series.highlighted');
		const segmentHighlight = chart.locator('.hours-segment-hover');
		await expect(tooltipRows).toHaveText(['Training · 1h 00m', 'Project · 3h 00m']);
		await expect(highlightedRow).toHaveText('Training · 1h 00m');
		expect(await segmentHighlight.boundingBox()).toEqual(trainingBar);
		await expect(page.getByText('Total · 4h 00m')).toBeVisible();
		await project.nth(1).hover();
		await expect(highlightedRow).toHaveText('Project · 3h 00m');
		expect(await segmentHighlight.boundingBox()).toEqual(projectBar);
		await page.mouse.move(trainingBar.x + trainingBar.width / 2, tileHoverHighlight.y + 8);
		await expect(barHighlight).toBeVisible();
		expect(await barHighlight.boundingBox()).toEqual(tileHoverHighlight);
		await expect(segmentHighlight).toHaveCount(0);
		await expect(highlightedRow).toHaveCount(0);
		const progress = page.getByText('Week in progress', { exact: true });
		await expect(progress).toBeHidden();
		await currentStripes.last().hover();
		const currentDay = (await page.locator('#day-' + currentMonday).boundingBox())!;
		expect((await barHighlight.boundingBox())!.x).toBeCloseTo(currentDay.x, 0);
		await expect(progress).toBeVisible();
		await page.getByRole('button', { name: 'Zoom in', exact: true }).hover();
		await expect(chartContainer).toHaveAttribute('data-outrostart', 'true');
		await expect(barHighlight).toBeHidden();
		await expect(page.locator('.hours-week-hover')).toHaveCount(0);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect(earlyTile).toHaveCSS('transition-duration', '0s');
		const selector = page.getByRole('navigation', { name: 'Hours chart sources' });
		const eraTrigger = selector.locator('button[aria-expanded]');
		await eraTrigger.click();
		await page.getByRole('group', { name: 'Visible hour sources' }).getByRole('button', { name: 'Project', exact: true }).click();
		await eraTrigger.press('Escape');
		await expect(project).toHaveCount(0);
		await expect(training).toHaveCount(2);
		await expect(currentStripes).toHaveCount(1);
		await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
		await training.first().scrollIntoViewIfNeeded();
		await expect
			.poll(async () => {
				const week = (await page.locator('#day-' + monday).boundingBox())!;
				const bar = (await training.first().boundingBox())!;
				return Math.max(
					Math.abs(bar.x + bar.width / 2 - week.x - week.width / 2),
					Math.abs(bar.width - week.width)
				);
			})
			.toBeLessThan(0.5);
		await eraTrigger.click();
		const sources = page.getByRole('group', { name: 'Visible hour sources' });
		await expect(sources.getByText('Era hours', { exact: true })).toBeVisible();
		await expect(sources.getByText('Other hours', { exact: true })).toBeVisible();
		await page
			.getByRole('group', { name: 'Visible hour sources' })
			.getByRole('button', { name: 'Gym time', exact: true })
			.click();
		const gym = chart.locator('[fill^="color-mix("][fill*="#d69aa8"]');
		await expect(gym).toHaveCount(2);
		await expect(training).toHaveCount(2);
		await expect(project).toHaveCount(0);
		const gymBar = (await gym.first().boundingBox())!;
		const eraBar = (await training.first().boundingBox())!;
		expect(gymBar.x).toBeCloseTo(eraBar.x, 0);
		expect(gymBar.y).toBeCloseTo(eraBar.y + eraBar.height, 0);
		const dots = chart.locator('pattern:not([patternTransform])');
		const stripes = chart.locator('pattern[patternTransform*="rotate"]');
		await expect(dots).toHaveCount(1);
		await expect(stripes).toHaveCount(1);
		const dottedBars = chart.locator(`[fill="url(#${await dots.getAttribute('id')})"]`);
		const stripedBars = chart.locator(`[fill="url(#${await stripes.getAttribute('id')})"]`);
		await expect(dottedBars).toHaveCount(2);
		await expect(stripedBars).toHaveCount(2);
		await expect(gym.last()).toHaveAttribute('fill', /var\(--ink\)/);
		const dottedBar = (await dottedBars.last().boundingBox())!;
		const gymBounds = (await gym.last().boundingBox())!;
		expect(dottedBar.x).toBeCloseTo(gymBounds.x);
		expect(dottedBar.width).toBeCloseTo(gymBounds.width);
		expect(dottedBar.y + dottedBar.height / 2).toBeCloseTo(gymBounds.y + gymBounds.height / 2);
		const dotCenters = await dots
			.locator('circle')
			.evaluateAll((circles) => circles.map((circle) => Number(circle.getAttribute('cx'))));
		expect((dotCenters[0] + dotCenters.at(-1)!) / 2).toBeCloseTo(gymBounds.width / 2);
		expect(await stripedBars.last().boundingBox()).toEqual(await gym.last().boundingBox());
	}
);

extendedTimelineTest('regular time fills the chart without eras', async ({ page, request }) => {
	const today = await fetchToday(request);
	const monday = addDays(today, -weekdayOffset(today) - 7);
	const tuesday = addDays(monday, 1);
	const wednesday = addDays(monday, 2);
	await seedData(request, {
		...emptyCalendar(),
		sleep: {
			[monday]: { start: null, end: null, duration: 470 },
			[tuesday]: { start: null, end: null, duration: 450 }
		},
		time: { [monday]: { gym: 65, reading: 0 }, [wednesday]: { gym: 75 } }
	});
	expect(
		(
			await request.put(`/api/days/${monday}/widgets/sleep/automated`, {
				data: { durationMinutes: 480 }
			})
		).ok()
	).toBe(true);
	await gotoReady(page, '/eras');
	const chartRegion = page.locator('.hours-chart');
	const filter = chartRegion.getByRole('navigation', { name: 'Hours chart sources' });
	const trigger = filter.locator('button[aria-expanded]');
	const panel = page.getByRole('group', { name: 'Visible hour sources' });
	const sleepSource = panel.getByRole('button', { name: 'Sleep', exact: true });
	const gymSource = panel.getByRole('button', { name: 'Gym time', exact: true });
	const chart = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const sleep = chart.locator('[fill^="color-mix("][fill*="#b49bd1"]');
	const gym = chart.locator('[fill^="color-mix("][fill*="#d69aa8"]');

	const timeline = page.getByRole('group', { name: 'Timeline grid' });
	expect(await timeline.evaluate((panel) => panel.scrollWidth > panel.clientWidth)).toBe(true);
	await expect(chart).toHaveCount(0);
	await trigger.click();
	await expect(panel.getByRole('button')).toHaveText(['All', 'Sleep', 'Gym time']);
	await expect(sleepSource).toBeInViewport({ ratio: 1 });
	await sleepSource.click();
	await gymSource.click();
	await expect(trigger).toHaveText('Hours (2)');
	await expect(sleep).toHaveCount(1);
	await expect(gym).toHaveCount(1);
	await trigger.press('Escape');
	const chartBounds = (await chart.boundingBox())!;
	const regionBounds = (await chartRegion.boundingBox())!;
	const triggerBounds = (await trigger.boundingBox())!;
	const hide = chartRegion.getByRole('button', { name: 'Hide hours chart' });
	const hideRightGap = () => hide.evaluate((button) => {
		const right = Math.min(
			button.closest('.hours-chart')!.getBoundingClientRect().right,
			button.closest('#timeline-panel')!.getBoundingClientRect().right
		);
		return right - button.getBoundingClientRect().right;
	});
	await expect.poll(hideRightGap).toBeGreaterThanOrEqual(0);
	await expect.poll(hideRightGap).toBeLessThanOrEqual(8);
	const weekdayBounds = (await timeline.locator('.weekday-labels').boundingBox())!;
	const visibleChartStart = Math.max(chartBounds.x, weekdayBounds.x + weekdayBounds.width);
	expect(regionBounds.height).toBeCloseTo(chartBounds.height);
	expect(triggerBounds.x - visibleChartStart).toBeLessThan(12);
	expect(triggerBounds.x).toBeGreaterThanOrEqual(visibleChartStart);
	expect(triggerBounds.y - chartBounds.y).toBeLessThan(12);
	expect(triggerBounds.y).toBeGreaterThanOrEqual(chartBounds.y);
	const dottedBars = chart.locator('[fill^="url("]');
	await expect(dottedBars).toHaveCount(2);
	await dottedBars.last().hover();
	const tooltip = page.getByRole('tooltip');
	await expect(tooltip.locator('.tooltip-series')).toHaveText([
		'Gym time · 2h 20m',
		'Sleep · 8h 00m'
	]);
	await expect(tooltip.locator('.tooltip-series.highlighted')).toHaveText('Gym time · 2h 20m');
	await dottedBars.first().hover();
	await expect(tooltip.locator('.tooltip-series.highlighted')).toHaveText('Sleep · 8h 00m');
	await expect(page.getByText('Total · 10h 20m', { exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Era Gantt chart' })).toHaveCount(0);

	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(trigger).toHaveText('Hours (2)');
	await expect(gym).toHaveCount(1);
	await trigger.click();
	await gymSource.dblclick({ delay: 150 });
	await expect(trigger).toHaveText('Hours (1)');
	await expect(sleep).toHaveCount(0);
	await expect(gym).toHaveCount(1);
	await sleepSource.press('Shift+Enter');
	await expect(sleep).toHaveCount(1);
	await expect(gym).toHaveCount(0);
	await trigger.press('Escape');
	await timeline.evaluate((panel) => { panel.scrollLeft = 0; });
	await expect(hide).toBeInViewport({ ratio: 1 });
	await expect.poll(hideRightGap).toBeLessThanOrEqual(8);
	await hide.click();
	await expect(chart).toHaveCount(0);
	await expect(trigger).toHaveText('Hours');
	await chartRegion.getByRole('button', { name: 'Show hours chart' }).click();
	await expect(trigger).toHaveText('Hours (1)');
	await expect(sleep).toHaveCount(1);
	await hide.click();
	await trigger.click();
	await panel.getByRole('button', { name: 'All', exact: true }).click();
	await expect(trigger).toHaveText('Hours (2)');
	await expect(chart).toBeVisible();
});

extendedTimelineTest(
	'numeric trends render stacked tracks below weekly hours with independent scales, tooltip, and persistence',
	async ({ page, request }) => {
		const today = await fetchToday(request);
		const currentMonday = addDays(today, -weekdayOffset(today));
		const prevMonday = addDays(currentMonday, -7);
		const prevTuesday = addDays(prevMonday, 1);
		const earlierMonday = addDays(currentMonday, -21);
		const midMonday = addDays(currentMonday, -14);
		await seedData(request, {
			...emptyCalendar(),
			eras: [
				{
					id: 'project',
					name: 'Project',
					description: '',
					archived: false,
					linkedValue: 'hours',
					palette: 'blue'
				},
				{
					id: 'pages',
					name: 'Pages',
					description: '',
					archived: false,
					linkedValue: 'number',
					palette: 'rose'
				}
			],
			eraDays: {
				[prevMonday]: {
					project: { values: { hours: 120 } },
					pages: { values: { number: 35 } }
				}
			},
			measures: {
				definitions: [
					{ id: 'water', name: 'Water', type: 'uint', palette: 'teal' },
					{ id: 'coffee', name: 'Coffee', type: 'uint', palette: 'rose' }
				],
				days: { [prevMonday]: { water: 6, coffee: 0 }, [prevTuesday]: { water: 8, coffee: 0 } }
			},
			counters: {
				[earlierMonday]: { weight: 73.5 },
				[prevMonday]: { weight: 72.0, steps: 8000 },
				[prevTuesday]: { weight: 73.0, steps: 10000 },
				[currentMonday]: { weight: 71.8, steps: 11000 }
			},
			nutrition: {
				[prevMonday]: [
					{ id: 'meal', name: 'Meal', quantity: 1, kcal: 2000, protein: 120, fat: 70, carbs: 210 }
				]
			}
		});

		await gotoReady(page, '/eras');
		const hoursChart = page.getByRole('img', { name: 'Weekly hours', exact: true });
		const weightTrack = page.getByRole('img', { name: 'Weight weekly trend', exact: true });
		const stepsTrack = page.getByRole('img', { name: 'Steps weekly trend', exact: true });
		const nutritionTrack = page.getByRole('img', { name: 'Nutrition weekly trend', exact: true });
		await expect(hoursChart).toBeVisible();
		await expect(weightTrack).toBeVisible();
		await expect(stepsTrack).toBeVisible();
		await expect(nutritionTrack).toBeVisible();

		const hoursBox = (await hoursChart.boundingBox())!;
		const weightBox = (await weightTrack.boundingBox())!;
		const stepsBox = (await stepsTrack.boundingBox())!;
		const nutritionBox = (await nutritionTrack.boundingBox())!;
		expect(weightBox.y).toBeGreaterThan(hoursBox.y + hoursBox.height);
		expect(stepsBox.y).toBeGreaterThan(weightBox.y + weightBox.height);
		expect(nutritionBox.y).toBeGreaterThan(stepsBox.y + stepsBox.height);

		const filter = page.getByRole('navigation', { name: 'Chart trend sources' });
		const trigger = filter.locator('button[aria-expanded]');
		await expect(trigger).toHaveText('Trends (3)');
		const hideHours = page.getByRole('button', { name: 'Hide hours chart' });
		await hideHours.click();
		await expect(hoursChart).toHaveCount(0);
		await expect(weightTrack).toBeVisible();
		await page.getByRole('button', { name: 'Show hours chart' }).click();
		await expect(hoursChart).toBeVisible();

		const scales = page.locator('.trends-scale');
		await expect(scales).toHaveCount(3);
		await expect(scales.nth(0)).toContainText('74');
		await expect(scales.nth(1)).toContainText('15k');
		await expect(scales.nth(2).locator('span')).toHaveText(['2250', '1.5k', '750', '0']);

		const weightDots = weightTrack.locator('circle');
		await weightDots.nth(1).scrollIntoViewIfNeeded();
		await weightDots.nth(1).hover();
		const tooltip = page.getByRole('tooltip');
		await expect(nutritionTrack.locator('.bar-part-label')).toHaveText(['120', '70', '210']);
		await expect(tooltip.locator('.tooltip-series').nth(0)).toHaveText(/Weight.*72\.5 kg.*72–73.*2d/);
		await expect(tooltip.locator('.tooltip-series').nth(1)).toHaveText(
			/Steps.*9,000.*8,000–10,000.*2d/
		);
		await expect(tooltip.locator('.tooltip-series').nth(2)).toHaveText(/Nutrition.*2,000 kcal.*1d/);
		await expect(tooltip.locator('.tooltip-part').nth(0)).toHaveText(/Undefined.*50 kcal.*3%/);
		await expect(tooltip.locator('.tooltip-part').nth(1)).toHaveText(
			/Carbs.*210 g.*840 kcal.*42%/
		);
		await expect(tooltip.locator('.tooltip-part').nth(2)).toHaveText(/Fat.*70 g.*630 kcal.*32%/);
		await expect(tooltip.locator('.tooltip-part').nth(3)).toHaveText(
			/Protein.*120 g.*480 kcal.*24%/
		);
		await expect(tooltip.locator('.tooltip-series.highlighted')).toContainText('Weight');

		const midDayBox = (await page.locator('#day-' + midMonday).boundingBox())!;
		await page.mouse.move(midDayBox.x + midDayBox.width / 2, weightBox.y + weightBox.height / 2);
		await expect(tooltip.locator('.tooltip-series').nth(0)).toHaveText(
			/Weight.*~73 kg.*interpolated/
		);

		await trigger.click();
		const panel = page.getByRole('group', { name: 'Visible trend sources' });
		await expect(panel.getByRole('button', { name: 'Sleep score', exact: true })).toHaveCount(0);
		await expect(panel.getByRole('button', { name: 'None', exact: true })).toHaveCount(0);
		await expect(panel.getByText('Eras', { exact: true })).toHaveCount(0);
		await expect(panel.getByRole('button', { name: 'Pages', exact: true })).toHaveCount(0);
		await expect(panel.getByRole('button', { name: 'Coffee', exact: true })).toHaveCount(0);
		await panel.getByRole('button', { name: 'Water', exact: true }).click();
		await expect(trigger).toHaveText('Trends (4)');
		await expect(page.locator('.trends-track')).toHaveCount(4);

		await page.evaluate((key) => {
			localStorage.setItem(key, localStorage.getItem(key) + ',era-pages,measure-coffee');
		}, TIMELINE_TRENDS_KEY);
		await page.reload();
		await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
		await expect(trigger).toHaveText('Trends (4)');
		await expect(page.locator('.trends-track')).toHaveCount(4);
		const hideTrends = page.getByRole('button', { name: 'Hide trends chart' });
		const rightGap = await hideTrends.evaluate((button) => Math.min(
			button.closest('.trends-track')!.getBoundingClientRect().right,
			button.closest('#timeline-panel')!.getBoundingClientRect().right
		) - button.getBoundingClientRect().right);
		expect(rightGap).toBeGreaterThanOrEqual(0);
		expect(rightGap).toBeLessThanOrEqual(8);
		await hideTrends.click();
		await expect(page.locator('.trends-track')).toHaveCount(0);
		await expect(trigger).toHaveText('Trends');
		await page.reload();
		await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
		await expect(page.locator('.trends-track')).toHaveCount(0);
		await trigger.click();
		await panel.getByRole('button', { name: 'Steps', exact: true }).dblclick({ delay: 150 });
		await expect(trigger).toHaveText('Trends (1)');
		await expect(stepsTrack).toBeVisible();
		await expect(weightTrack).toHaveCount(0);
		await panel.getByRole('button', { name: 'All', exact: true }).click();
		await expect(page.locator('.trends-track')).toHaveCount(4);
		await panel.getByRole('button', { name: 'Weight', exact: true }).dblclick({ delay: 150 });
		await expect(trigger).toHaveText('Trends (1)');
		await expect(weightTrack).toBeVisible();
		await expect(stepsTrack).toHaveCount(0);
		await expect(nutritionTrack).toHaveCount(0);
		await panel.getByRole('button', { name: 'All', exact: true }).click();
		await expect(page.locator('.trends-track')).toHaveCount(4);
	}
);
