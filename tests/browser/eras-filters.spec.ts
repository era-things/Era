import { DEFAULT_BACKDROP_COLOR } from '../../src/lib/backdrop-color';
import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';
import { clickDay, hoverDay, sampleDayColor, tileHasNonFillPixels } from './grid-helpers';

const extendedTimelineTest = test.extend({ timelineDays: 300 });
const fullTimelineTest = test.extend({ timelineDays: 'full' });

test('the era hours filter survives reload, navigation, and a new tab', async ({
	context,
	page,
	request
}) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	await seedData(request, {
		...emptyCalendar(),
		backdropColor: { ...DEFAULT_BACKDROP_COLOR, variation: 0 },
		eras: ['Project', 'Study', 'Travel'].map((name) => ({
			id: name.toLowerCase(),
			name,
			description: '',
			archived: false,
			palette: 'violet',
			linkedValue: 'hours'
		})),
		eraDays: {
			[today]: { project: { marked: true, values: { hours: 30 } }, study: { values: { hours: 45 } } },
			[yesterday]: { travel: { values: { hours: 60 } } }
		},
		backdrops: [{ id: 'berlin', name: 'Berlin', description: '', archived: false, palette: 'blue' }],
		backdropDays: { [today]: 'berlin', [yesterday]: 'berlin' }
	});
	const eraFilter = (tab: typeof page) =>
		tab.getByRole('navigation', { name: 'Hours chart sources' });
	const trigger = (tab: typeof page) => eraFilter(tab).locator('button[aria-expanded]');
	const filters = (tab: typeof page) => tab.getByRole('group', { name: 'Visible hour sources' });
	const visibleEras = (tab: typeof page) => filters(tab).getByRole('button', { pressed: true });
	const square = (tab: typeof page, day = today) => tab.locator('#day-' + day);
	const backdropColor = 'rgb(145, 181, 217)';

	await gotoReady(page, '/eras');
	await expect.poll(() => sampleDayColor(page, yesterday)).toBe(backdropColor);
	await expect.poll(() => sampleDayColor(page, today)).toBe(backdropColor);
	await expect(square(page)).toHaveAccessibleName(/Berlin · Project \(0h 30m\) · Study \(0h 45m\)$/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(false);
	await expect(page.getByRole('group', { name: 'Day eras' }).getByRole('link', { name: 'Project' }).locator('svg')).toBeVisible();
	await trigger(page).click();
	await filters(page).getByRole('button', { name: 'Study' }).click();
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(trigger(page)).toHaveText('Hours (2)');
	await trigger(page).click();
	await expect(visibleEras(page)).toHaveText(['Project', 'Travel']);

	await page.getByRole('tab', { name: 'Today' }).click();
	await page.getByRole('tab', { name: 'Grid' }).click();
	await expect(page).toHaveURL('/');
	await expect(eraFilter(page)).toHaveCount(0);
	await page.getByRole('tab', { name: 'Eras', exact: true }).click();
	await trigger(page).click();
	await expect(visibleEras(page)).toHaveText(['Project', 'Travel']);
	await filters(page).getByRole('button', { name: 'Project', exact: true }).click();
	await filters(page).getByRole('button', { name: 'Travel', exact: true }).click();
	await expect(trigger(page)).toHaveText('Hours');
	await expect(visibleEras(page)).toHaveCount(0);
	await expect.poll(() => sampleDayColor(page, today)).toBe(backdropColor);
	await expect(square(page)).toHaveAccessibleName(/Project \(0h 30m\) · Study \(0h 45m\)$/);
	await expect(page.getByRole('img', { name: 'Weekly hours' })).toHaveCount(0);

	const newTab = await context.newPage();
	await gotoReady(newTab, '/eras?era=study');
	await expect(trigger(newTab)).toHaveText('Hours');
	await trigger(newTab).click();
	await expect(visibleEras(newTab)).toHaveCount(0);
	await expect.poll(() => sampleDayColor(newTab, today)).toBe(backdropColor);

	await filters(newTab).getByRole('button', { name: 'All', exact: true }).click();
	await expect(newTab).toHaveURL('/eras?era=study');
	await expect(trigger(newTab)).toHaveText('Hours (3)');
	await gotoReady(newTab, '/');
	await expect(eraFilter(newTab)).toHaveCount(0);
	await expect.poll(() => sampleDayColor(newTab, today)).toBe(backdropColor);
	await expect(square(newTab)).toHaveAccessibleName(/Berlin · Project \(0h 30m\) · Study \(0h 45m\)$/);
});

fullTimelineTest('Grid pins the day preview and shares the Eras sidebar', async ({ page, request }) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{
				id: 'project',
				name: 'Project',
				description: '',
				archived: false,
				palette: 'violet',
				icon: 'BriefcaseBusiness',
				linkedValue: 'none'
			},
			{
				id: 'study',
				name: 'Study',
				description: '',
				archived: true,
				palette: 'teal',
				icon: 'BookOpen',
				linkedValue: 'none'
			}
		],
		eraDays: {
			[today]: { project: { marked: true }, study: { marked: true } },
			[yesterday]: { project: { marked: true } }
		}
	});
	await gotoReady(page, '/');
	const timeline = page.getByRole('group', { name: 'Timeline grid' });
	const square = timeline.locator('#day-' + today);
	const preview = page.getByRole('group', { name: 'Day preview' }).locator('time');
	await expect(preview).toHaveAttribute('datetime', today);
	await hoverDay(page, yesterday);
	await expect(preview).toHaveAttribute('datetime', yesterday);
	await expect(preview).toContainText(yesterday.slice(0, 4));
	await preview.hover();
	await expect(preview).toHaveAttribute('datetime', today);
	await expect(page.getByRole('navigation', { name: 'Hours chart sources' })).toHaveCount(0);
	await expect(square).toHaveAccessibleName(/Project · Study$/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(false);
	const zoomOut = page.getByRole('button', { name: 'Zoom out' });
	await zoomOut.click();
	await zoomOut.click();
	await expect(page.getByRole('button', { name: 'Reset zoom to 100%' })).toHaveText('50%');
	await expect(square).toHaveAccessibleName(/Project · Study$/);
	await page.getByRole('button', { name: 'Reset zoom to 100%' }).click();

	const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
	const dayTab = sidebar.getByRole('tab', { name: 'Selected day' });
	const stackTab = sidebar.getByRole('tab', { name: 'Eras stack' });
	const day = sidebar.getByRole('complementary', { name: 'Selected day' });
	await expect(day).toBeVisible();
	await dayTab.press('ArrowRight');
	await expect(stackTab).toBeFocused();
	const project = sidebar.getByRole('article', { name: 'Project' });
	await project.locator(`a[href$="&day=${yesterday}"]`).click();
	await expect(page).toHaveURL('/?era=project&day=' + yesterday);
	await expect(day.locator('time')).toHaveAttribute('datetime', yesterday);
	await expect(dayTab).toHaveAttribute('aria-selected', 'true');

	await expect(square).toHaveAccessibleName(/Project · Study$/);
	const previewTop = (await preview.boundingBox())!.y;
	const moved = await timeline.evaluate((panel) => {
		const top = panel.scrollTop;
		panel.scrollTop += top > 300 ? -300 : 300;
		return panel.scrollTop !== top;
	});
	expect(moved).toBe(true);
	await expect(preview).toBeInViewport();
	expect((await preview.boundingBox())!.y).toBe(previewTop);

	await page.setViewportSize({ width: 390, height: 800 });
	await expect(preview).toBeInViewport({ ratio: 1 });
	await expect(preview).toHaveAttribute('datetime', yesterday);
	await expect(preview).toContainText(yesterday.slice(0, 4));
});

extendedTimelineTest(
	'overlapping eras, filter isolation, day editing, and history navigation',
	async ({ page, request }) => {
		const today = await fetchToday(request);
		const newest = addDays(today, -35);
		const marked = addDays(newest, -1);
		const gap = addDays(newest, -2);
		const older = addDays(newest, -95);
		const unrelated = addDays(newest, 1);
		const future = addDays(today, 1);
		const futureMarked = addDays(today, 2);
		await seedData(request, {
			...emptyCalendar(),
			timelineColor: '#406c99',
			notes: {
				[marked]: 'The **second chapter** begins.\n\n' + 'More notes for this day. '.repeat(12)
			},
			eras: [
				{
					id: 'project',
					name: 'Pet Project',
					description: 'Work on the demo',
					archived: false,
					autoMarkedThrough: today,
					palette: 'violet',
					icon: 'BriefcaseBusiness',
					linkedValue: 'hours'
				},
				{
					id: 'winter',
					name: 'Winter Arc',
					description: 'Keep a winter routine',
					archived: false,
					palette: 'teal',
					icon: 'Mountain',
					linkedValue: 'none'
				},
				{
					id: 'summer',
					name: 'Summer training and weekend projects',
					description: '',
					archived: false,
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
				[gap]: { winter: { marked: true } },
				[older]: {
					project: { marked: true, values: { hours: 95 } },
					winter: { marked: true },
					study: { values: { boolean: true } }
				},
				[addDays(older, 1)]: { study: { values: { boolean: false } } },
				[futureMarked]: { summer: { marked: true } }
			}
		});
		await gotoReady(page, '/eras');
		const grid = page.getByRole('group', { name: 'Days aligned by weekday' });
		const square = (date: string) => grid.locator('#day-' + date);
		const background = (date: string) => sampleDayColor(page, date);
		const border = (date: string) => sampleDayColor(page, date, 0, 12);
		const unrelatedColor = await background(unrelated);
		const futureColor = await background(future);
		const pastBorder = await border(unrelated);
		const futureBorder = await border(future);
		const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
		const dayTab = sidebar.getByRole('tab', { name: 'Selected day' });
		const stackTab = sidebar.getByRole('tab', { name: 'Eras stack' });
		const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
		const day = page.getByRole('complementary', { name: 'Selected day' });
		const selectedDay = sidebar.locator('.panel-date time');
		const selector = page.getByRole('navigation', { name: 'Hours chart sources' });
		const dayPreview = page.getByRole('group', { name: 'Day preview' });
		const trigger = selector.locator('button[aria-expanded]');
		const filters = page.getByRole('group', { name: 'Visible hour sources' });
		const reset = filters.getByRole('button', { name: 'All', exact: true });
		const project = filters.getByRole('button', { name: 'Pet Project' });
		await stackTab.click();
		const tags = drawer.getByRole('tablist', { name: 'Select era' });
		const projectTag = tags.getByRole('tab', { name: 'Pet Project', exact: true });
		const winterTag = tags.getByRole('tab', { name: 'Winter Arc', exact: true });
		const cards = drawer.getByRole('article');
		const projectCard = drawer.getByRole('article', { name: 'Pet Project' });
		const winterCard = drawer.getByRole('article', { name: 'Winter Arc' });

		await clickDay(page, newest);
		await expect(square(newest)).toHaveAccessibleName(/Pet Project \(0h 00m\)$/);
		await clickDay(page, gap);
		await expect(square(gap)).toHaveAccessibleName(/Winter Arc$/);
		await expect.poll(() => background(gap)).toBe(unrelatedColor);
		await expect.poll(() => background(futureMarked)).toBe(futureColor);
		await expect.poll(() => border(gap)).toBe(pastBorder);
		await expect.poll(() => border(futureMarked)).toBe(futureBorder);
		await expect.poll(() => tileHasNonFillPixels(page, marked, 'center')).toBe(false);
		await clickDay(page, marked);
		await expect(square(marked)).toHaveAccessibleName(/Pet Project · Winter Arc$/);
		await clickDay(page, older);
		await expect(square(older)).toHaveAccessibleName(
			/Pet Project \(1h 35m\) · Winter Arc · Study \(On\)$/
		);
		const projectDays = projectCard.getByRole('button', { name: 'Days 3' });
		await expect(projectDays).toHaveAttribute('aria-expanded', 'true');
		await expect(projectCard.getByRole('list', { name: 'Linked days' })).toBeVisible();
		await expect(projectCard.locator('.history-month h3')).toHaveCount(
			new Set([newest, marked, older].map((date) => date.slice(0, 7))).size
		);
		const storyDay = projectCard.locator(`a[href$="&day=${marked}"]`);
		await expect(storyDay).toHaveText(String(Number(marked.slice(-2))));
		await expect(storyDay).toHaveAccessibleDescription(/The second chapter begins\. More notes/);
		const zeroDay = projectCard.locator(`a[href$="&day=${newest}"]`);
		const highDay = projectCard.locator(`a[href$="&day=${older}"]`);
		await expect(zeroDay).toHaveAccessibleName(/0h 00m$/);
		await expect(highDay).toHaveAccessibleName(/1h 35m$/);
		const lowColor = await zeroDay.evaluate((tile) => getComputedStyle(tile).backgroundColor);
		await expect(highDay).not.toHaveCSS('background-color', lowColor);
		await expect(storyDay).not.toHaveCSS('background-color', lowColor);
		await winterTag.click();
		await expect(winterCard.getByRole('button', { name: 'Days 3' })).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await projectTag.click();

		await expect(trigger).toHaveText('Hours (1)');
		await trigger.click();
		await expect(filters.getByRole('button')).toHaveText(['All', 'Pet Project']);
		await project.click();
		await expect(trigger).toHaveText('Hours');
		await expect(page.getByRole('img', { name: 'Weekly hours' })).toHaveCount(0);
		await clickDay(page, marked);
		await expect(square(marked)).toHaveAccessibleName(/Pet Project · Winter Arc$/);
		await clickDay(page, older);
		await expect(square(older)).toHaveAccessibleName(/Pet Project \(1h 35m\) · Winter Arc · Study \(On\)$/);
		await expect(tags.getByRole('tab')).toHaveCount(4);
		await expect(cards).toHaveCount(1);
		await reset.click();
		await trigger.press('Escape');
		await expect(filters).toBeHidden();
		await hoverDay(page, marked);
		await expect(dayPreview.locator('time')).toHaveAttribute('datetime', marked);
		await expect(dayPreview).toContainText(marked.slice(0, 4));
		await expect(dayPreview).not.toContainText(/Pet Project|Winter Arc/);
		await clickDay(page, marked);
		await expect(square(marked)).not.toHaveAttribute('title', /./);
		await expect(stackTab).toHaveAttribute('aria-selected', 'true');
		await expect(selectedDay).toHaveAttribute('datetime', marked);
		await sidebar.getByRole('button', { name: 'Open day' }).click();
		await expect(dayTab).toHaveAttribute('aria-selected', 'true');
		await expect(selector).toBeVisible();
		await expect(day.locator('time')).toHaveAttribute('datetime', marked);
		const dayEras = day.getByRole('group', { name: 'Day eras' });
		await expect(dayEras.getByRole('link', { name: 'Pet Project' }).locator('svg')).toBeVisible();
		await expect(dayEras.getByRole('link', { name: 'Winter Arc' }).locator('svg')).toBeVisible();
		await day.getByRole('textbox', { name: 'Notes' }).fill('Edited from Eras');
		await expect
			.poll(async () => (await (await request.get('/api/data')).json()).notes[marked]?.trimEnd())
			.toBe('Edited from Eras');

		await stackTab.click();
		await projectCard
			.getByRole('list', { name: 'Linked days' })
			.locator(`a[href="/eras?era=project&day=${older}"]`)
			.click();
		await expect(page).toHaveURL('/eras?era=project&day=' + older);
		await expect(day.locator('time')).toHaveAttribute('datetime', older);
		await page.goBack();
		await expect(square(older)).toHaveAccessibleName(/Pet Project \(1h 35m\) · Winter Arc · Study \(On\)$/);
		await expect(drawer.getByRole('heading', { name: 'Pet Project' })).toBeVisible();
	}
);
