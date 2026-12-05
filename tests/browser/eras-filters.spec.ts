import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';

const extendedTimelineTest = test.extend({ timelineDays: 300 });
const fullTimelineTest = test.extend({ timelineDays: 'full' });

test('the era filter survives reload, navigation, and a new tab', async ({
	context,
	page,
	request
}) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	await seedData(request, {
		...emptyCalendar(),
		eras: ['Project', 'Study', 'Travel'].map((name) => ({
			id: name.toLowerCase(),
			name,
			description: '',
			archived: false,
			palette: 'violet',
			linkedValue: 'none'
		})),
		eraDays: { [today]: { project: { marked: true } } },
		locations: [{ id: 'berlin', name: 'Berlin', description: '', archived: false, palette: 'blue' }],
		locationDays: { [today]: 'berlin', [yesterday]: 'berlin' }
	});
	const eraFilter = (tab: typeof page) =>
		tab.getByRole('navigation', { name: 'Eras', exact: true });
	const trigger = (tab: typeof page) => eraFilter(tab).locator('button[aria-expanded]');
	const filters = (tab: typeof page) => eraFilter(tab).getByRole('group', { name: 'Visible eras' });
	const visibleEras = (tab: typeof page) => filters(tab).getByRole('button', { pressed: true });
	const square = (tab: typeof page, day = today) => tab.locator('#day-' + day);
	const stamp = (tab: typeof page) => square(tab).locator('.era-stamps svg.lucide-bookmark');
	const locationColor = 'rgb(145, 181, 217)';

	await gotoReady(page, '/eras');
	await expect(square(page, yesterday)).toHaveCSS('background-color', locationColor);
	await expect(square(page)).toHaveCSS('background-color', locationColor);
	const [red, green, blue] = await stamp(page).evaluate((icon) => {
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d')!;
		context.fillStyle = getComputedStyle(icon).color;
		context.fillRect(0, 0, 1, 1);
		return Array.from(context.getImageData(0, 0, 1, 1).data);
	});
	expect(red).toBeLessThan(145);
	expect(green).toBeLessThan(181);
	expect(blue).toBeLessThan(217);
	expect(blue).toBeGreaterThan(green);
	expect(green).toBeGreaterThan(red);
	const tile = (await square(page).boundingBox())!;
	const inset = (await stamp(page).boundingBox())!;
	expect(inset.width).toBeLessThan(tile.width);
	expect(inset.height).toBeCloseTo(inset.width);
	expect(inset.x + inset.width / 2).toBeCloseTo(tile.x + tile.width / 2, 1);
	expect(inset.y + inset.height / 2).toBeCloseTo(tile.y + tile.height / 2, 1);
	await trigger(page).click();
	await filters(page).getByRole('button', { name: 'Study' }).click();
	await page.reload();
	await expect(trigger(page)).toHaveText('Custom');
	await trigger(page).click();
	await expect(visibleEras(page)).toHaveText(['Project', 'Travel']);

	await page.getByRole('tab', { name: 'Today' }).click();
	await page.getByRole('tab', { name: 'Grid' }).click();
	await expect(page).toHaveURL('/');
	await trigger(page).click();
	await expect(visibleEras(page)).toHaveText(['Project', 'Travel']);
	await filters(page).getByRole('button', { name: 'Nothing', exact: true }).click();
	await expect(trigger(page)).toHaveText('Nothing');
	await expect(visibleEras(page)).toHaveText(['Nothing']);
	await expect(square(page)).toHaveCSS('background-color', locationColor);
	await expect(stamp(page)).toHaveCount(0);

	const newTab = await context.newPage();
	await gotoReady(newTab, '/eras?era=study');
	await expect(trigger(newTab)).toHaveText('Study');
	await gotoReady(newTab, '/eras');
	await trigger(newTab).click();
	await expect(visibleEras(newTab)).toHaveText(['Nothing']);
	await expect(square(newTab)).toHaveCSS('background-color', locationColor);

	await gotoReady(newTab, '/eras?era=study');
	await trigger(newTab).click();
	await filters(newTab).getByRole('button', { name: 'All', exact: true }).click();
	await expect(newTab).toHaveURL('/eras');
	await expect(trigger(newTab)).toHaveText('All');
	await gotoReady(newTab, '/');
	await expect(trigger(newTab)).toHaveText('All');
	await expect(square(newTab)).toHaveCSS('background-color', locationColor);
	await expect(stamp(newTab)).toBeVisible();
});

fullTimelineTest('Grid pins the era filter and shares the Eras sidebar', async ({ page, request }) => {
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
	const stamps = square.locator('.era-stamps svg');
	const preview = page.getByRole('group', { name: 'Day preview' }).locator('time');
	await expect(preview).toHaveAttribute('datetime', today);
	await timeline.locator('#day-' + yesterday).hover();
	await expect(preview).toHaveAttribute('datetime', yesterday);
	await expect(preview).toContainText(yesterday.slice(0, 4));
	await preview.hover();
	await expect(preview).toHaveAttribute('datetime', today);
	const selector = page.getByRole('navigation', { name: 'Eras', exact: true });
	const trigger = selector.locator('button[aria-expanded]');
	const filters = selector.getByRole('group', { name: 'Visible eras' });
	await expect(trigger).toHaveText('All');
	await expect(stamps).toHaveCount(2);
	const zoomOut = page.getByRole('button', { name: 'Zoom out' });
	await zoomOut.click();
	await zoomOut.click();
	await expect(page.getByRole('button', { name: 'Reset zoom to 100%' })).toHaveText('50%');
	await expect(stamps).toHaveCount(1);
	await expect(square.locator('.era-stamp-overflow')).toBeVisible();
	await expect(square).toHaveAccessibleName(/Project · Study$/);
	await page.getByRole('button', { name: 'Reset zoom to 100%' }).click();
	await expect(stamps).toHaveCount(2);
	await trigger.click();
	await filters.getByRole('button', { name: 'Project' }).click();
	await expect(trigger).toHaveText('Study');
	await expect(stamps).toHaveClass(/lucide-book-open/);
	await filters.getByRole('button', { name: 'Study' }).press('Escape');

	const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
	const dayTab = sidebar.getByRole('tab', { name: 'Selected day' });
	const stackTab = sidebar.getByRole('tab', { name: 'Eras stack' });
	const day = sidebar.getByRole('complementary', { name: 'Selected day' });
	await expect(day).toBeVisible();
	await dayTab.press('ArrowRight');
	await expect(stackTab).toBeFocused();
	const project = sidebar.getByRole('article', { name: 'Project' });
	await project.getByRole('button', { name: 'Show on grid' }).click();
	await expect(trigger).toHaveText('Project');
	await expect(stamps).toHaveClass(/lucide-briefcase-business/);
	await project.getByRole('button', { name: 'Days 2' }).click();
	await project.locator(`a[href$="&day=${yesterday}"]`).click();
	await expect(page).toHaveURL('/?era=project&day=' + yesterday);
	await expect(day.locator('time')).toHaveAttribute('datetime', yesterday);
	await expect(dayTab).toHaveAttribute('aria-selected', 'true');

	await trigger.click();
	await filters.getByRole('button', { name: 'All', exact: true }).click();
	await expect(page).toHaveURL('/');
	await expect(stamps).toHaveCount(2);
	const filterTop = (await trigger.boundingBox())!.y;
	const moved = await timeline.evaluate((panel) => {
		const top = panel.scrollTop;
		panel.scrollTop += top > 300 ? -300 : 300;
		return panel.scrollTop !== top;
	});
	expect(moved).toBe(true);
	await expect(trigger).toBeInViewport();
	expect((await trigger.boundingBox())!.y).toBe(filterTop);

	await page.setViewportSize({ width: 390, height: 800 });
	await expect(preview).toBeInViewport({ ratio: 1 });
	await expect(preview).toHaveAttribute('datetime', yesterday);
	await expect(preview).toContainText(yesterday.slice(0, 4));
	await trigger.press('Escape');
	await trigger.click();
	await filters.getByRole('button', { name: 'Study' }).click();
	await expect(trigger).toHaveText('Project');
	await expect(stamps).toHaveClass(/lucide-briefcase-business/);
});

extendedTimelineTest(
	'overlapping era stamps, filter isolation, day editing, and history navigation',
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
			emojis: { [marked]: '🏋️' },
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
		const stamps = (date: string) => square(date).locator('.era-stamps svg');
		const overflow = (date: string) => square(date).locator('.era-stamp-overflow');
		const background = (date: string) =>
			square(date).evaluate((cell) => getComputedStyle(cell).backgroundColor);
		const shadow = (date: string) =>
			square(date).evaluate((cell) => getComputedStyle(cell).boxShadow);
		const unrelatedColor = await background(unrelated);
		const futureColor = await background(future);
		const pastShadow = await shadow(unrelated);
		const futureShadow = await shadow(future);
		const sidebar = page.getByRole('complementary', { name: 'Timeline sidebar' });
		const dayTab = sidebar.getByRole('tab', { name: 'Selected day' });
		const stackTab = sidebar.getByRole('tab', { name: 'Eras stack' });
		const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
		const day = page.getByRole('complementary', { name: 'Selected day' });
		const selectedDay = sidebar.locator('.panel-date time');
		const selectedDate = await selectedDay.getAttribute('datetime');
		const selector = page.getByRole('navigation', { name: 'Eras', exact: true });
		const dayPreview = page.getByRole('group', { name: 'Day preview' });
		const trigger = selector.locator('button[aria-expanded]');
		const filters = selector.getByRole('group', { name: 'Visible eras' });
		const reset = filters.getByRole('button', { name: 'All', exact: true });
		const project = filters.getByRole('button', { name: 'Pet Project' });
		const winter = filters.getByRole('button', { name: 'Winter Arc' });
		await stackTab.click();
		const tags = drawer.getByRole('tablist', { name: 'Select era' });
		const projectTag = tags.getByRole('tab', { name: 'Pet Project', exact: true });
		const winterTag = tags.getByRole('tab', { name: 'Winter Arc', exact: true });
		const cards = drawer.getByRole('article');
		const projectCard = drawer.getByRole('article', { name: 'Pet Project' });
		const winterCard = drawer.getByRole('article', { name: 'Winter Arc' });

		await expect(stamps(newest)).toHaveClass(/lucide-briefcase-business/);
		await expect(stamps(gap)).toHaveClass(/lucide-mountain/);
		await expect(square(gap)).toHaveCSS('background-color', unrelatedColor);
		await expect(square(futureMarked)).toHaveCSS('background-color', futureColor);
		await expect(square(gap)).toHaveCSS('box-shadow', pastShadow);
		await expect(square(futureMarked)).toHaveCSS('box-shadow', futureShadow);
		await expect(stamps(marked)).toHaveClass([/lucide-briefcase-business/, /lucide-mountain/]);
		await expect(overflow(marked)).toHaveCount(0);
		await expect(square(marked)).not.toContainText('🏋️');
		await expect(square(marked)).not.toHaveAccessibleName(/🏋️/);
		await expect(square(marked)).toHaveAccessibleName(/Pet Project · Winter Arc$/);
		await expect(stamps(older)).toHaveClass([/lucide-briefcase-business/, /lucide-mountain/]);
		await expect(overflow(older)).toHaveCount(1);
		await expect(square(older)).toHaveAccessibleName(
			/Pet Project \(1h 35m\) · Winter Arc · Study \(On\)$/
		);
		const projectDays = projectCard.getByRole('button', { name: 'Days 3' });
		await projectDays.click();
		await expect(projectCard.getByRole('list', { name: 'Linked days' })).toBeVisible();
		await expect(projectCard.locator('.history-month h3')).toHaveCount(
			new Set([newest, marked, older].map((date) => date.slice(0, 7))).size
		);
		const storyDay = projectCard.locator(`a[href$="&day=${marked}"]`);
		await expect(storyDay).toContainText('🏋️');
		const preview = storyDay.locator('.note-preview');
		await expect(preview).toContainText('The second chapter begins. More notes');
		await expect(preview).toHaveCSS('white-space', 'nowrap');
		await expect(preview).toHaveCSS('text-overflow', 'ellipsis');
		await winterTag.click();
		await expect(winterCard.getByRole('button', { name: 'Days 3' })).toHaveAttribute(
			'aria-expanded',
			'false'
		);
		await projectTag.click();

		await expect(trigger).toHaveText('All');
		await expect(filters).toBeHidden();
		await trigger.click();
		await expect(reset).toHaveAttribute('aria-pressed', 'true');
		await expect(filters.getByRole('button', { pressed: true })).toHaveCount(5);
		const pressedAfterClick = await project.evaluate(async (chip) => {
			chip.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
			await new Promise(requestAnimationFrame);
			return chip.getAttribute('aria-pressed');
		});
		expect(pressedAfterClick).toBe('false');
		await expect(page).toHaveURL('/eras');
		await expect(selectedDay).toHaveAttribute('datetime', selectedDate!);
		await expect(project).toHaveAttribute('aria-pressed', 'false');
		await expect(projectCard).toBeVisible();
		await expect(tags.getByRole('tab')).toHaveCount(4);
		await expect(cards).toHaveCount(1);
		await expect(reset).toHaveAttribute('aria-pressed', 'false');
		await expect(trigger).toHaveText('Custom');
		await expect(winter).toHaveAttribute('aria-pressed', 'true');
		await expect(stamps(marked)).toHaveClass(/lucide-mountain/);
		await expect(overflow(marked)).toHaveCount(0);
		await expect(stamps(newest)).toHaveCount(0);

		const summer = filters.getByRole('button', { name: 'Summer training and weekend projects' });
		await summer.click();
		await filters.getByRole('button', { name: 'Study' }).click();
		await expect(filters.getByRole('button', { pressed: true })).toHaveCount(1);
		await expect(trigger).toHaveText('Winter Arc');
		await expect(cards).toHaveCount(1);
		await expect(projectCard).toBeVisible();
		await expect(stamps(newest)).toHaveCount(0);
		await expect(square(marked)).toHaveAccessibleName(/Winter Arc$/);
		await expect(square(unrelated)).toHaveCSS('background-color', unrelatedColor);
		await expect(square(future)).toHaveCSS('background-color', futureColor);
		await expect(selectedDay).toHaveAttribute('datetime', selectedDate!);

		await reset.click();
		await expect(trigger).toHaveText('All');
		await expect(reset).toHaveAttribute('aria-pressed', 'true');
		await expect(stamps(marked)).toHaveClass([/lucide-briefcase-business/, /lucide-mountain/]);
		await project.click();
		await expect(project).toHaveAttribute('aria-pressed', 'false');
		const stopWatching = await page.locator('#timeline-panel').evaluateHandle((panel) => {
			let hidGrid = false;
			const observer = new MutationObserver((records) => {
				hidGrid ||=
					records.some((record) => record.oldValue?.includes('hidden')) ||
					getComputedStyle(panel).visibility === 'hidden';
			});
			observer.observe(panel, { attributeFilter: ['style'], attributeOldValue: true });
			return () => {
				observer.disconnect();
				return hidGrid;
			};
		});
		await project.dblclick({ delay: 150 });
		await expect(page).toHaveURL('/eras');
		await expect(selectedDay).toHaveAttribute('datetime', selectedDate!);
		await expect(filters.getByRole('button', { pressed: true })).toHaveCount(1);
		await expect(trigger).toHaveText('Pet Project');
		await expect(project).toHaveAttribute('aria-pressed', 'true');
		await expect(winter).toHaveAttribute('aria-pressed', 'false');
		await expect(drawer.getByRole('heading', { name: 'Pet Project' })).toBeVisible();
		await expect(square(newest)).toHaveAccessibleName(/Pet Project \(0h 00m\)$/);
		await expect(stamps(newest)).toHaveClass(/lucide-briefcase-business/);
		await expect(stamps(marked)).toHaveClass(/lucide-briefcase-business/);
		await expect(overflow(marked)).toHaveCount(0);
		expect(await stopWatching.evaluate((stop) => stop())).toBe(false);
		await stopWatching.dispose();
		await expect(stamps(gap)).toHaveCount(0);
		await expect(square(gap)).toHaveCSS('box-shadow', pastShadow);
		await expect(square(futureMarked)).toHaveCSS('box-shadow', futureShadow);
		await expect(square(unrelated)).toHaveCSS('background-color', unrelatedColor);
		await expect(square(older)).toHaveAccessibleName(/Pet Project \(1h 35m\)$/);
		await winter.press('Escape');
		await expect(filters).toBeHidden();
		await expect(trigger).toBeFocused();
		await square(marked).hover();
		await expect(dayPreview.locator('time')).toHaveAttribute('datetime', marked);
		await expect(dayPreview).toContainText(marked.slice(0, 4));
		await expect(dayPreview).not.toContainText('🏋️');
		await expect(dayPreview).not.toContainText(/Pet Project|Winter Arc/);
		await expect(square(marked)).not.toHaveAttribute('title', /./);
		await square(marked).click();
		await expect(stackTab).toHaveAttribute('aria-selected', 'true');
		await expect(selectedDay).toHaveAttribute('datetime', marked);
		await sidebar.getByRole('button', { name: 'Open day' }).click();
		await expect(dayTab).toHaveAttribute('aria-selected', 'true');
		await expect(selector).toBeVisible();
		await expect(day.locator('time')).toHaveAttribute('datetime', marked);
		await day.getByRole('textbox', { name: 'Notes' }).fill('Edited from Eras');
		await expect
			.poll(async () => (await (await request.get('/api/data')).json()).notes[marked]?.trimEnd())
			.toBe('Edited from Eras');

		await stackTab.click();
		await trigger.click();
		await project.click();
		await expect(filters.getByRole('button', { pressed: true })).toHaveText(['Nothing']);
		await expect(trigger).toHaveText('Nothing');
		await expect(cards).toHaveCount(1);
		await expect(stamps(marked)).toHaveCount(0);
		await winter.press('Shift+Enter');
		await expect(stamps(gap)).toHaveClass(/lucide-mountain/);
		await expect(stamps(newest)).toHaveCount(0);
		await reset.click();
		await expect(page).toHaveURL('/eras');
		await expect(stamps(marked)).toHaveClass([/lucide-briefcase-business/, /lucide-mountain/]);
		await expect(filters).toBeVisible();
		const row = (await selector.boundingBox())!;
		await page.mouse.click(row.x + row.width - 4, row.y + row.height / 2);
		await expect(filters).toBeHidden();
		await trigger.click();
		await dayTab.click();
		await expect(filters).toBeHidden();
		await expect(drawer).toBeHidden();
		await expect(grid).toBeVisible();
		await expect(day).toBeVisible();
		await stackTab.click();
		await projectCard.getByRole('button', { name: 'Show on grid' }).click();
		await expect(stamps(newest)).toHaveClass(/lucide-briefcase-business/);

		await projectCard.getByRole('button', { name: /^Days / }).click();
		await projectCard
			.getByRole('list', { name: 'Linked days' })
			.locator(`a[href="/eras?era=project&day=${older}"]`)
			.click();
		await expect(page).toHaveURL('/eras?era=project&day=' + older);
		await expect(day.locator('time')).toHaveAttribute('datetime', older);
		await page.goBack();
		await expect(stamps(older)).toHaveClass(/lucide-briefcase-business/);
		await expect(drawer.getByRole('heading', { name: 'Pet Project' })).toBeVisible();
	}
);
