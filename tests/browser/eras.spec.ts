import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { eraIconCount } from '../../src/lib/era-icons';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';
import { clickDay, tileHasNonFillPixels } from './grid-helpers';

test('number and boolean linked values can be edited without losing a previous type', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [low, middle, high] = [-5, -4, -3].map((offset) => addDays(today, offset));
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'training', name: 'Training', description: '', archived: false, linkedValue: 'number' }
		],
		eraDays: {
			[low]: { training: { marked: true, values: { number: 2 } } },
			[middle]: { training: { marked: true, values: { number: 6 } } },
			[high]: { training: { marked: true, values: { number: 10 } } }
		}
	});
	await gotoReady(page, '/eras?era=training');
	const square = (date: string) => page.locator('#day-' + date);
	const stackTab = page.getByRole('tab', { name: 'Eras stack' });
	const dayTab = page.getByRole('tab', { name: 'Selected day' });
	const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
	const day = page.getByRole('complementary', { name: 'Selected day' });
	const tags = day.getByRole('group', { name: 'Day eras' });
	const measures = day.getByRole('region', { name: 'Custom measurements' });
	const value = measures.getByRole('spinbutton', { name: 'Training' });
	await expect(drawer.getByTitle('Total', { exact: true }).locator('dd')).toHaveText('18');
	await expect(drawer.getByTitle('Average', { exact: true }).locator('dd')).toHaveText('6');
	await expect(drawer.getByTitle('Minimum–maximum').locator('dd')).toHaveText('2–10');
	const history = drawer.getByRole('list', { name: 'Linked days' });
	await expect(history.locator('.history-tile')).toHaveCount(3);
	const numericColors = await history.locator('.history-tile').evaluateAll((tiles) =>
		tiles.map((tile) => getComputedStyle(tile).backgroundColor)
	);
	expect(new Set(numericColors).size).toBe(3);
	await expect(square(high)).toHaveAccessibleName(/Training \(10\)$/);
	await clickDay(page, low);
	await expect(square(low)).toHaveAccessibleName(/Training \(2\)$/);
	await clickDay(page, middle);
	await expect(square(middle)).toHaveAccessibleName(/Training \(6\)$/);
	await page.getByRole('button', { name: 'Open day' }).click();
	await expect(tags.getByRole('link', { name: 'Training' })).toBeVisible();
	await expect(tags.locator('input')).toHaveCount(0);
	await value.fill('8');
	await value.press('Tab');
	await expect(square(middle)).toHaveAccessibleName(/Training \(8\)$/);

	async function changeType(kind: string) {
		await stackTab.click();
		await drawer.getByRole('button', { name: 'Edit', exact: true }).click();
		await drawer.getByLabel('Linked value').selectOption(kind);
		await drawer.getByRole('button', { name: 'Save changes' }).click();
		await dayTab.click();
	}
	await changeType('boolean');
	const checkbox = measures.getByRole('checkbox', { name: 'Training' });
	await expect(checkbox).toHaveCount(0);
	await day.getByRole('button', { name: 'Add widget', exact: true }).click();
	await day.getByRole('button', { name: 'Training', exact: true }).click();
	await expect(square(middle)).toHaveAccessibleName(/Training \(Off\)$/);
	await checkbox.check();
	await expect(square(middle)).toHaveAccessibleName(/Training \(On\)$/);
	await checkbox.uncheck();
	await expect(square(middle)).toHaveAccessibleName(/Training \(Off\)$/);
	await changeType('number');
	await expect(value).toHaveValue('8');
	await expect(checkbox).toHaveCount(0);
	await expect(square(middle)).toHaveAccessibleName(/Training \(8\)$/);
	await expect
		.poll(async () => (await (await request.get('/api/eras/training')).json()).days[middle].values)
		.toEqual({ boolean: false, number: 8 });

	await measures.getByRole('button', { name: 'Remove Training from day' }).click();
	await expect(value).toHaveCount(0);
	await expect(tags.getByRole('link', { name: 'Training' })).toBeVisible();
	await day.getByRole('button', { name: 'Add widget', exact: true }).click();
	await day.getByRole('button', { name: 'Training', exact: true }).click();
	await expect(value).toHaveValue('');
	await value.fill('-1.5');
	await value.press('Tab');
	await expect
		.poll(async () => (await (await request.get('/api/eras/training')).json()).days[middle].values)
		.toEqual({ boolean: false, number: -1.5 });
});

test('overlapping eras, daily time, range marking, and archive round-trip', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	const tomorrow = addDays(today, 1);
	await gotoReady(page, '/eras');
	const stackTab = page.getByRole('tab', { name: 'Eras stack' });
	await stackTab.click();
	const stack = page.getByRole('tabpanel', { name: 'Eras stack' });
	const projectCard = stack.getByRole('article', { name: 'Pet Project' });
	const winterCard = stack.getByRole('article', { name: 'Winter Arc' });

	await page.getByRole('button', { name: 'New era' }).click();
	const create = page.getByRole('button', { name: 'Create era' });
	await expect(create).toBeDisabled();
	await expect(create).toHaveCSS('color', 'rgb(98, 110, 102)');
	await page.getByLabel('Name', { exact: true }).fill('Pet Project');
	const description = page.getByRole('textbox', { name: 'Description', exact: true });
	await description.fill('Ship a **playable** demo');
	await expect(page.getByLabel('Linked value')).toHaveValue('none');
	await page.getByLabel('Linked value').selectOption('hours');
	await page.getByRole('radio', { name: 'Violet' }).check();
	await expect(create).toHaveCSS('background-color', 'rgb(35, 105, 91)');
	await create.click();
	await expect(page.getByRole('heading', { name: 'Pet Project' })).toBeVisible();
	await expect(
		projectCard.getByRole('region', { name: 'Era description' }).locator('strong')
	).toHaveText('playable');
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await description.fill('Finish the demo');
	await expect(page.getByRole('radio', { name: 'Violet' })).toBeChecked();
	await page.getByRole('radio', { name: 'Blue' }).check();
	await page.getByRole('button', { name: 'Save changes' }).click();

	await page.getByRole('button', { name: 'New era' }).click();
	await page.getByLabel('Name', { exact: true }).fill('Winter Arc');
	await page.getByRole('button', { name: 'Create era' }).click();
	await expect(page.getByRole('heading', { name: 'Winter Arc' })).toBeVisible();
	await winterCard.getByRole('button', { name: 'Mark date range' }).click();
	await page.getByLabel('From', { exact: true }).fill(yesterday);
	await page.getByLabel('Through', { exact: true }).fill(tomorrow);
	await winterCard.getByRole('button', { name: 'Mark days', exact: true }).click();
	const history = winterCard.getByRole('region', { name: 'Era history' });
	const list = history.getByRole('list', { name: 'Linked days' });
	await expect(list.locator('.history-tile')).toHaveCount(3);
	await list.locator(`[data-date="${yesterday}"]`).click();
	await expect(page.locator('#day-' + yesterday)).toBeVisible();
	await page.getByRole('button', { name: 'Open day' }).click();
	const day = page.getByRole('complementary', { name: 'Selected day' });
	await expect(day.locator('time')).toHaveAttribute('datetime', yesterday);
	await expect(day.getByRole('link', { name: 'Winter Arc' })).toBeVisible();

	await day.getByRole('button', { name: 'Add widget', exact: true }).click();
	await day.getByRole('button', { name: 'Pet Project timer' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toHaveCount(0);
	const hours = day.getByRole('spinbutton', { name: 'Pet Project hours' });
	await expect(hours).toBeFocused();
	await hours.fill('2');
	await hours.press('Enter');
	await expect(day.getByRole('link', { name: 'Pet Project' })).toBeVisible();
	await expect(day.locator('.tag').filter({ hasText: 'Pet Project' })).toHaveCSS(
		'border-inline-start-width',
		'0px'
	);
	await expect(
		day.getByRole('region', { name: 'Pet Project timer' }).locator('.time-widget')
	).toHaveCSS('background-color', 'rgb(229, 237, 246)');
	await day.getByRole('button', { name: '+ Era' }).click();
	await day.getByRole('button', { name: 'Pet Project', exact: true }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toHaveCount(1);
	await day.getByRole('button', { name: 'Remove Pet Project timer' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toBeVisible();
	await day.getByRole('button', { name: 'Unmark Pet Project' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toHaveCount(0);

	await day.getByRole('button', { name: 'Add widget', exact: true }).click();
	await day.getByRole('button', { name: 'Pet Project timer' }).click();
	const minutes = day.getByRole('spinbutton', { name: 'Pet Project minutes' });
	await minutes.fill('35');
	await minutes.press('Enter');
	await day.getByRole('link', { name: 'Pet Project' }).click();
	const projectHistory = projectCard.getByRole('region', { name: 'Era history' });
	await expect(projectHistory.getByTitle('Total time').locator('dd')).toHaveText('0h 35m');
	await expect(page.getByText('Finish the demo')).toBeVisible();
	await projectCard.getByRole('button', { name: 'Archive', exact: true }).click();
	const projectTag = stack.getByRole('tablist', { name: 'Select era' })
		.getByRole('tab', { name: 'Pet Project', exact: true });
	await expect(projectTag).toHaveAttribute('title', 'Pet Project (archived)');
	await expect(projectTag).toHaveAttribute('aria-selected', 'true');
	await expect(projectCard.getByRole('button', { name: 'Restore' })).toBeVisible();
	const selector = page.getByRole('navigation', { name: 'Hours chart sources' });
	const trigger = selector.locator('button[aria-expanded]');
	const filters = page.getByRole('group', { name: 'Visible hour sources' });
	const archivedEra = filters.getByRole('button', { name: 'Pet Project' });
	await expect(trigger).toHaveText('Hours (1)');
	const eraPath = new URL(page.url()).search;
	const id = new URLSearchParams(eraPath).get('era');
	await expect
		.poll(async () => (await request.get('/api/eras/' + id)).json())
		.toMatchObject({ archived: true, palette: 'blue' });
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(projectTag).toHaveAttribute('aria-selected', 'true');
	await expect(projectHistory.getByTitle('Total time').locator('dd')).toHaveText('0h 35m');
	await trigger.click();
	await expect(filters.getByText('Archived eras', { exact: true })).toBeVisible();
	await expect(archivedEra).toHaveAttribute('aria-pressed', 'true');
	await archivedEra.press('Escape');
	await projectHistory.getByRole('list', { name: 'Linked days' }).locator('.history-tile').click();
	await page.getByRole('button', { name: 'Open day' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toBeVisible();
	await day.getByRole('button', { name: 'Remove Pet Project timer' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toHaveCount(0);
	await expect(day.getByRole('link', { name: 'Winter Arc' })).toBeVisible();
	const addWidget = day.getByRole('button', { name: 'Add widget', exact: true });
	await addWidget.click();
	await expect(day.getByRole('button', { name: 'Pet Project timer', exact: true })).toHaveCount(0);
	await addWidget.press('Escape');
	await stackTab.click();
	await projectCard.getByRole('button', { name: 'Restore' }).click();
	await expect(projectCard.getByRole('button', { name: 'Archive', exact: true })).toBeVisible();
	await expect
		.poll(async () => (await (await request.get('/api/eras/' + id)).json()).archived)
		.toBe(false);
});

test('deleting an era via edit requires confirmation and deletes all marked days', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [dayA, dayB] = [-2, -1].map((offset) => addDays(today, offset));
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'focus', name: 'Focus', description: '', archived: false, linkedValue: 'number' },
			{ id: 'keep', name: 'Keep', description: '', archived: false, linkedValue: 'none' }
		],
		eraDays: {
			[dayA]: {
				focus: { marked: true, values: { number: 3 } },
				keep: { marked: true }
			},
			[dayB]: {
				focus: { marked: true }
			}
		}
	});
	await gotoReady(page, '/eras?era=focus');
	const stack = page.getByRole('tabpanel', { name: 'Eras stack' });
	const focusCard = stack.getByRole('article', { name: 'Focus' });
	const keepCard = stack.getByRole('article', { name: 'Keep' });

	await page.getByRole('tab', { name: 'Eras stack' }).click();
	await focusCard.getByRole('button', { name: 'Edit', exact: true }).click();
	await focusCard.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(
		focusCard.getByText('Are you sure you want to delete Focus and all its marked days?')
	).toBeVisible();
	await focusCard.getByRole('button', { name: 'Cancel', exact: true }).last().click();
	await expect(focusCard.getByRole('button', { name: 'Delete era' })).toHaveCount(0);
	await expect(focusCard).toBeVisible();

	await focusCard.getByRole('button', { name: 'Delete', exact: true }).click();
	await focusCard.getByRole('button', { name: 'Delete era', exact: true }).click();
	await expect(focusCard).toHaveCount(0);
	await expect(keepCard).toBeVisible();
	await expect(page).toHaveURL(/\/eras$/);
	await clickDay(page, dayB);
	await expect(page.locator('#day-' + dayB)).not.toHaveAccessibleName(/Focus/);
	await expect
		.poll(async () => (await request.get('/api/eras/focus')).status())
		.toBe(404);
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(stack.getByRole('article', { name: 'Focus' })).toHaveCount(0);
	await clickDay(page, dayB);
	await expect(page.locator('#day-' + dayB)).not.toHaveAccessibleName(/Focus/);
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).eraDays)
		.toEqual({ [dayA]: { keep: { marked: true } } });
});

test('era icons can be searched, set on creation, and edited independently of the palette', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	await gotoReady(page, '/eras');
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	await page.getByRole('button', { name: 'New era' }).click();
	await page.getByLabel('Name', { exact: true }).fill('Sunset');
	const hexInput = page.getByLabel('Custom hex color', { exact: true });
	await hexInput.fill('#e11d48');
	const pickerTrigger = page.getByRole('button', { name: 'Choose era icon' });
	const picker = page.getByRole('dialog', { name: 'Era icon' });
	const search = picker.getByRole('combobox', { name: 'Search icons' });
	await pickerTrigger.click();
	await expect(search).toBeFocused();
	const options = picker.getByRole('option');
	await expect(options.first()).toHaveAttribute('aria-setsize', String(eraIconCount));
	expect(await options.count()).toBeLessThan(100);
	await search.press('End');
	const finalOption = picker.getByRole('option', { name: 'Zoom Out', exact: true });
	await expect(finalOption).toHaveAttribute('aria-posinset', String(eraIconCount));
	await expect(finalOption).toHaveAttribute('aria-selected', 'true');
	await search.fill('zzzz');
	await expect(picker.getByText('No matching icons')).toBeVisible();
	await search.fill('home');
	await expect(picker.getByRole('option', { name: 'House', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await search.fill('gym workout');
	await picker.getByRole('option', { name: 'Dumbbell', exact: true }).click();
	await expect(picker).toBeHidden();
	await expect(pickerTrigger).toBeFocused();
	await expect(pickerTrigger).toContainText('Dumbbell');
	await page.getByRole('button', { name: 'Create era' }).click();

	const card = page.getByRole('article', { name: 'Sunset' });
	await card.getByRole('button', { name: 'Mark date range' }).click();
	await card.getByRole('button', { name: 'Mark days', exact: true }).click();
	await expect(page.locator('#day-' + today)).toHaveAccessibleName(/Sunset$/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(false);
	const dayTab = page.getByRole('tab', { name: 'Selected day' });
	const icon = page.getByRole('group', { name: 'Day eras' }).getByRole('link', { name: 'Sunset' }).locator('svg');
	await dayTab.click();
	await expect(icon).toHaveClass(/lucide-dumbbell/);
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	await card.getByRole('button', { name: 'Edit', exact: true }).click();
	await pickerTrigger.click();
	await expect(search).toHaveValue('');
	await search.fill('ZODIAC CAPRICON');
	await expect(picker.getByRole('option', { name: 'Zodiac Capricorn', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await search.press('Enter');
	await expect(pickerTrigger).toContainText('Zodiac Capricorn');
	await card.getByRole('button', { name: 'Save changes' }).click();
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).eras[0])
		.toMatchObject({ icon: 'ZodiacCapricorn', palette: '#e11d48' });
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await dayTab.click();
	await expect(icon).toHaveClass(/lucide-zodiac-capricorn/);
	await expect
		.poll(() => icon.locator('use').evaluate((node) => (node as SVGUseElement).getBBox().width))
		.toBeGreaterThan(0);
});

test('history grid tumbler switches between day of month and linked value and persists', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [dayZero, dayMarked, dayHours, dayWhole] = [-4, -3, -2, -1].map((offset) =>
		addDays(today, offset)
	);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'hours' },
			{ id: 'plain', name: 'Plain', description: '', archived: false, linkedValue: 'none' },
			{ id: 'rest', name: 'Rest', description: '', archived: false, linkedValue: 'sleep' },
			{ id: 'mass', name: 'Mass', description: '', archived: false, linkedValue: 'weight' },
			{ id: 'code', name: 'Code', description: '', archived: false, linkedValue: 'github-commits' }
		],
		eraDays: {
			[dayZero]: { project: { marked: true, values: { hours: 0 } }, plain: { marked: true } },
			[dayMarked]: { project: { marked: true }, mass: { marked: true }, code: { marked: true } },
			[dayHours]: { project: { marked: true, values: { hours: 95 } } },
			[dayWhole]: {
				project: { marked: true, values: { hours: 120 } },
				rest: { marked: true },
				mass: { marked: true },
				code: { marked: true }
			}
		},
		counters: {
			[dayMarked]: { weight: 71.2 },
			[dayWhole]: { weight: 73 }
		},
		githubActivity: {
			[dayMarked]: { commits: 2, additions: 10, deletions: 4 },
			[dayWhole]: { commits: 4, additions: 20, deletions: 5 }
		},
		sleep: {
			[dayWhole]: { start: 1410, end: 420, duration: 450 }
		}
	});
	await gotoReady(page, '/eras?era=project');
	const stackTab = page.getByRole('tab', { name: 'Eras stack' });
	const drawer = page.getByRole('tabpanel', { name: 'Eras stack' });
	const tags = drawer.getByRole('tablist', { name: 'Select era' });
	const projectCard = drawer.getByRole('article', { name: 'Project' });
	const plainCard = drawer.getByRole('article', { name: 'Plain' });
	const restCard = drawer.getByRole('article', { name: 'Rest' });
	const massCard = drawer.getByRole('article', { name: 'Mass' });
	const codeCard = drawer.getByRole('article', { name: 'Code' });
	const toggle = projectCard.getByRole('group', { name: 'Cell display' });
	const dateBtn = toggle.getByRole('button', { name: 'Date', exact: true });
	const valueBtn = toggle.getByRole('button', { name: 'Value', exact: true });
	const tile = (card: typeof projectCard, date: string) => card.locator(`[data-date="${date}"]`);

	await expect(dateBtn).toHaveAttribute('aria-pressed', 'true');
	await expect(valueBtn).toHaveAttribute('aria-pressed', 'false');
	await expect(tile(projectCard, dayHours)).toHaveText(String(Number(dayHours.slice(-2))));

	await valueBtn.click();
	await expect(dateBtn).toHaveAttribute('aria-pressed', 'false');
	await expect(valueBtn).toHaveAttribute('aria-pressed', 'true');
	await expect(tile(projectCard, dayZero)).toHaveText('0');
	await expect(tile(projectCard, dayMarked)).toHaveText('');
	await expect(tile(projectCard, dayHours)).toHaveText('1.6');
	await expect(tile(projectCard, dayWhole)).toHaveText('2');

	await tags.getByRole('tab', { name: 'Rest', exact: true }).click();
	await expect(tile(restCard, dayWhole)).toHaveText('7.5');
	await expect(restCard.getByTitle('Total time').locator('dd')).toHaveText('7h 30m');

	await tags.getByRole('tab', { name: 'Mass', exact: true }).click();
	await expect(massCard.getByTitle('Full delta').locator('dd')).toHaveText('Δ 1.8 kg');
	await expect(massCard.getByTitle('Minimum–maximum').locator('dd')).toHaveText('71.2–73 kg');
	await expect(massCard.getByTitle('Average', { exact: true })).toHaveCount(0);

	await tags.getByRole('tab', { name: 'Code', exact: true }).click();
	await expect(codeCard.getByTitle('Total', { exact: true }).locator('dd')).toHaveText('6 commits');
	await expect(codeCard.getByTitle('Average', { exact: true }).locator('dd')).toHaveText('3 commits');
	await expect(codeCard.getByTitle('Minimum–maximum')).toHaveCount(0);

	await tags.getByRole('tab', { name: 'Plain', exact: true }).click();
	await expect(plainCard.getByRole('group', { name: 'Cell display' })).toHaveCount(0);
	await expect(tile(plainCard, dayZero)).toHaveText(String(Number(dayZero.slice(-2))));

	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await tags.getByRole('tab', { name: 'Project', exact: true }).click();
	await expect(valueBtn).toHaveAttribute('aria-pressed', 'true');
	await expect(tile(projectCard, dayHours)).toHaveText('1.6');

	await dateBtn.click();
	await expect(dateBtn).toHaveAttribute('aria-pressed', 'true');
	await expect(tile(projectCard, dayHours)).toHaveText(String(Number(dayHours.slice(-2))));
	await expect(projectCard.locator('.history-month h3').last()).toContainText(
		/ - \d+(\.\d+)? hours?$/
	);
	await expect(projectCard.locator('.history-scroll-dot')).toHaveCount(0);

	await valueBtn.click();
	await tile(projectCard, dayMarked).click();
	await expect(stackTab).toHaveAttribute('aria-selected', 'true');
	await expect(tile(projectCard, dayMarked)).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('#day-' + dayMarked)).toBeVisible();

	const selectedRow = projectCard.getByRole('group', { name: 'Selected day value' });
	await expect(selectedRow).toContainText('3 days ago');
	await expect(selectedRow.locator('.selected-day-value')).toHaveCount(0);
	await selectedRow.getByRole('button', { name: 'Add time', exact: true }).click();
	const hoursInput = selectedRow.getByRole('spinbutton', { name: 'Project hours' });
	const minutesInput = selectedRow.getByRole('spinbutton', { name: 'Project minutes' });
	await expect(hoursInput).toBeFocused();
	await hoursInput.fill('1');
	await hoursInput.press('Tab');
	await expect(minutesInput).toBeFocused();
	await minutesInput.fill('30');
	await minutesInput.press('Enter');
	await expect(selectedRow).toContainText('1h 30m');
	await expect(hoursInput).toHaveCount(0);
	await expect(tile(projectCard, dayMarked)).toHaveText('1.5');
	await expect(projectCard.getByTitle('Total time').locator('dd')).toHaveText('5h 05m');
	await expect
		.poll(async () => (await (await request.get('/api/eras/project')).json()).days[dayMarked].values)
		.toEqual({ hours: 90 });

	await selectedRow.getByRole('button', { name: 'Add time', exact: true }).click();
	await selectedRow.getByRole('button', { name: '+15m', exact: true }).click();
	await expect(selectedRow).toContainText('1h 45m');
	await selectedRow.getByRole('button', { name: '+1h', exact: true }).click();
	await expect(selectedRow).toContainText('2h 45m');
	await selectedRow.getByRole('button', { name: 'Clear value' }).click();
	await expect(selectedRow.locator('.selected-day-value')).toHaveCount(0);
	await expect(tile(projectCard, dayMarked)).toHaveText('');
	await expect(projectCard.getByTitle('Total time').locator('dd')).toHaveText('3h 35m');

	await tags.getByRole('tab', { name: 'Rest', exact: true }).click();
	await tile(restCard, dayWhole).click();
	const restRow = restCard.getByRole('group', { name: 'Selected day value' });
	await expect(restRow).toContainText('Yesterday');
	await expect(restRow).toContainText('7h 30m');
	await restRow.getByRole('button', { name: 'Add time', exact: true }).click();
	await restRow.getByRole('spinbutton', { name: 'Rest hours' }).fill('8');
	await restRow.getByRole('spinbutton', { name: 'Rest hours' }).press('Enter');
	await expect(restRow).toContainText('8h 30m');
	await expect(tile(restCard, dayWhole)).toHaveText('8.5');
});
