import { addDays, weekdayOffset } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';

const extendedTimelineTest = test.extend({ timelineDays: 300 });

test('weekly bars are present in the first Eras frame when the chart loads slowly', async ({
	page,
	request
}) => {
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
	await page.route(/echarts[_/-]core/, async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		await route.continue();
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
		await expect(page.locator('#day-' + wednesday)).toHaveCSS('--era-fill', '#91b5d9');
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
		await expect(earlyTile).toHaveCSS('transition-property', 'box-shadow');
		await expect(earlyTile).toHaveCSS('transition-duration', '0.12s');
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
		await expect(page.getByText('Project · 3h 00m')).toBeVisible();
		await expect(page.getByText('Total · 4h 00m')).toBeVisible();
		await page.mouse.move(trainingBar.x + trainingBar.width / 2, tileHoverHighlight.y + 8);
		await expect(barHighlight).toBeVisible();
		expect(await barHighlight.boundingBox()).toEqual(tileHoverHighlight);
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
		const selector = page.getByRole('navigation', { name: 'Eras', exact: true });
		await selector.getByRole('button', { name: 'All', exact: true }).click();
		await selector.getByRole('button', { name: 'Project', exact: true }).click();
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
		const hourSources = page.getByRole('navigation', { name: 'Chart time sources' });
		await hourSources.getByRole('button', { name: 'Other hours', exact: true }).click();
		await hourSources.getByRole('button', { name: 'Gym time', exact: true }).click();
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
		expect(await dottedBars.last().boundingBox()).toEqual(await gym.last().boundingBox());
		expect(await stripedBars.last().boundingBox()).toEqual(await gym.last().boundingBox());
	}
);

test('regular time sources can populate the weekly chart without eras', async ({
	page,
	request
}) => {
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
		time: { [monday]: { gym: 65 }, [wednesday]: { gym: 75 } }
	});
	expect(
		(
			await request.put(`/api/days/${monday}/widgets/sleep/automated`, {
				data: { durationMinutes: 480 }
			})
		).ok()
	).toBe(true);
	await gotoReady(page, '/eras');
	const filter = page.getByRole('navigation', { name: 'Chart time sources' });
	const trigger = filter.locator('button[aria-expanded]');
	const panel = filter.getByRole('group', { name: 'Visible time sources' });
	const chart = page.getByRole('img', { name: 'Weekly hours', exact: true });
	const sleep = chart.locator('[fill^="color-mix("][fill*="#b49bd1"]');
	const gym = chart.locator('[fill^="color-mix("][fill*="#d69aa8"]');

	await expect(chart).toHaveCount(0);
	await trigger.click();
	await expect(panel.getByRole('button', { name: 'None', pressed: true })).toBeVisible();
	await panel.getByRole('button', { name: 'Sleep', exact: true }).click();
	await panel.getByRole('button', { name: 'Gym time', exact: true }).click();
	await expect(trigger).toHaveText('Other hours (2)');
	await expect(sleep).toHaveCount(1);
	await expect(gym).toHaveCount(1);
	await trigger.press('Escape');
	const dottedBars = chart.locator('[fill^="url("]');
	await expect(dottedBars).toHaveCount(2);
	await dottedBars.last().hover();
	await expect(page.getByText('Sleep · 8h 00m', { exact: true })).toBeVisible();
	await expect(page.getByText('Gym time · 2h 20m', { exact: true })).toBeVisible();
	await expect(page.getByText('Total · 10h 20m', { exact: true })).toBeVisible();
	await expect(page.locator('#day-' + monday)).not.toHaveAttribute('data-era-state');

	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(trigger).toHaveText('Other hours (2)');
	await expect(gym).toHaveCount(1);
	await trigger.click();
	await panel.getByRole('button', { name: 'None', exact: true }).click();
	await expect(chart).toHaveCount(0);
	await expect(trigger).toHaveText('Other hours');
});
