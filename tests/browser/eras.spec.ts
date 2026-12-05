import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { eraIconCount } from '../../src/lib/era-icons';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { test, expect } from './fixtures';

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
	await expect(square(low)).toHaveAccessibleName(/Training \(2\)$/);
	await expect(square(middle)).toHaveAccessibleName(/Training \(6\)$/);
	await expect(square(high)).toHaveAccessibleName(/Training \(10\)$/);
	await square(middle).click();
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
	await history.getByRole('button', { name: 'Days 3' }).click();
	await expect(list.getByRole('link')).toHaveCount(3);
	const dateColumns = await list
		.locator('time')
		.evaluateAll((dates) =>
			dates.map((date) => [...date.children].map((part) => part.getBoundingClientRect().x))
		);
	expect(dateColumns[0]).toHaveLength(4);
	expect(dateColumns[1]).toEqual(dateColumns[0]);
	expect(dateColumns[2]).toEqual(dateColumns[0]);
	await list.locator(`a[href$="&day=${yesterday}"]`).click();
	await expect(page).toHaveURL(new RegExp(`/eras\\?era=[^&]+&day=${yesterday}$`));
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
	const selector = page.getByRole('navigation', { name: 'Eras', exact: true });
	const trigger = selector.locator('button[aria-expanded]');
	const filters = selector.getByRole('group', { name: 'Visible eras' });
	const archivedEra = filters.getByRole('button', { name: 'Pet Project' });
	await expect(trigger).toHaveText('Pet Project');
	const eraPath = new URL(page.url()).search;
	const id = new URLSearchParams(eraPath).get('era');
	await expect
		.poll(async () => (await request.get('/api/eras/' + id)).json())
		.toMatchObject({ archived: true, palette: 'blue' });
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(projectTag).toHaveAttribute('aria-selected', 'true');
	await expect(projectHistory.getByTitle('Total time').locator('dd')).toHaveText('0h 35m');
	await projectHistory.getByRole('button', { name: /^Days / }).click();
	await projectHistory.getByRole('list', { name: 'Linked days' }).getByRole('link').click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toBeVisible();
	await day.getByRole('button', { name: 'Remove Pet Project timer' }).click();
	await expect(day.getByRole('link', { name: 'Pet Project' })).toHaveCount(0);
	await expect(day.getByRole('link', { name: 'Winter Arc' })).toBeVisible();
	await day.getByRole('button', { name: 'Add widget', exact: true }).click();
	await expect(day.getByRole('button', { name: 'Pet Project timer', exact: true })).toHaveCount(0);
	await stackTab.click();
	await trigger.click();
	await expect(archivedEra).toHaveAttribute('aria-pressed', 'true');
	await filters.getByRole('button', { name: 'All', exact: true }).click();
	await expect(trigger).toHaveText('All');
	if (!(await filters.isVisible())) await trigger.click();
	await expect(filters.getByText('Archived', { exact: true })).toBeVisible();
	await expect(archivedEra).toHaveAttribute('aria-pressed', 'true');
	await archivedEra.dblclick();
	await expect(trigger).toHaveText('Pet Project');
	await archivedEra.press('Escape');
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
	await expect(page.locator('#day-' + dayB + ' .era-stamps')).toHaveCount(0);
	await expect
		.poll(async () => (await request.get('/api/eras/focus')).status())
		.toBe(404);
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(stack.getByRole('article', { name: 'Focus' })).toHaveCount(0);
	await expect(page.locator('#day-' + dayB + ' .era-stamps')).toHaveCount(0);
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
	const stamp = page.locator('#day-' + today + ' .era-stamps svg');
	await expect(stamp).toHaveClass(/lucide-dumbbell/);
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
	await expect(stamp).toHaveClass(/lucide-zodiac-capricorn/);
	await expect
		.poll(() => stamp.locator('use').evaluate((node) => (node as SVGUseElement).getBBox().width))
		.toBeGreaterThan(0);
});

test('era stamp controls preview and save stable variations across views and reloads', async ({
	page,
	context,
	request
}) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'reading', name: 'Reading', description: '', archived: false, linkedValue: 'none' }],
		eraDays: { [today]: { reading: { marked: true } }, [yesterday]: { reading: { marked: true } } }
	});
	const other = await context.newPage();
	await gotoReady(other, '/');
	await gotoReady(page, '/eras');
	const tile = (tab: typeof page, day = today) => tab.locator(`#day-${day} .era-stamp-icon`);
	const style = (stamp: ReturnType<typeof tile>) => stamp.evaluate((element) => {
		const icon = getComputedStyle(element.querySelector('svg')!);
		return { opacity: getComputedStyle(element).opacity, width: icon.width, transform: icon.transform };
	});
	const defaultStyle = await style(tile(page));
	expect(defaultStyle.opacity).toBe('1');
	await expect(tile(other)).toHaveCSS('opacity', '1');

	await page.getByRole('tab', { name: 'Eras stack' }).click();
	const card = page.getByRole('article', { name: 'Reading' });
	await card.getByRole('button', { name: 'Edit', exact: true }).click();
	await card.getByText('Stamp appearance', { exact: true }).click();
	await card.getByRole('spinbutton', { name: 'Size', exact: true }).fill('150');
	await card.getByRole('spinbutton', { name: 'Rotation', exact: true }).fill('45');
	const previewCell = card.locator('.stamp-preview .preview-cell').last();
	const cellBounds = (await previewCell.boundingBox())!;
	const iconBounds = (await previewCell.locator('svg').boundingBox())!;
	expect(iconBounds.width).toBeLessThan(cellBounds.width);
	expect(iconBounds.height).toBeLessThan(cellBounds.height);

	for (const [label, value] of [
		['Opacity', '60'],
		['Opacity variation', '20'],
		['Size', '75'],
		['Size variation', '10'],
		['Rotation', '20'],
		['Rotation variation', '10']
	]) {
		await card.getByRole('spinbutton', { name: label, exact: true }).fill(value);
	}
	const preview = card.locator('.stamp-preview .era-stamp-icon').last();
	const previewStyle = await style(preview);
	expect(Number(previewStyle.opacity)).toBeLessThan(1);
	expect(parseFloat(previewStyle.width)).toBeLessThan(parseFloat(defaultStyle.width));
	expect(previewStyle.transform).not.toBe(defaultStyle.transform);
	await card.getByRole('button', { name: 'Save changes' }).click();
	await expect.poll(() => style(tile(page))).toEqual(previewStyle);
	await expect.poll(() => style(tile(other))).toEqual(previewStyle);
	const yesterdayStyle = await style(tile(page, yesterday));
	expect(yesterdayStyle).not.toEqual(previewStyle);
	await page.reload();
	await expect.poll(() => style(tile(page))).toEqual(previewStyle);
	await expect.poll(() => style(tile(page, yesterday))).toEqual(yesterdayStyle);
});

test('era stamp frequency hides icons between weekly dates and can return to daily', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const first = addDays(today, -14);
	const skipped = addDays(today, -1);
	const unmarked = addDays(today, -7);
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'reading', name: 'Reading', description: '', archived: false, linkedValue: 'none' }],
		eraDays: Object.fromEntries([today, skipped, first].map((day) => [day, { reading: { marked: true } }]))
	});
	await gotoReady(page, '/eras');
	const square = (day: string) => page.locator('#day-' + day);
	const stamp = (day: string) => square(day).locator('.era-stamp-icon');
	const card = page.getByRole('article', { name: 'Reading' });
	const frequency = card.getByRole('spinbutton', { name: 'Show every' });
	async function openAppearance() {
		await page.getByRole('tab', { name: 'Eras stack' }).click();
		await card.getByRole('button', { name: 'Edit', exact: true }).click();
		await card.getByText('Stamp appearance', { exact: true }).click();
	}
	await expect(stamp(skipped)).toHaveCount(1);
	await openAppearance();
	await expect(frequency).toHaveValue('1');
	await expect(frequency).toHaveAttribute('max', '7');
	await frequency.fill('7');
	await expect(card.locator('.stamp-preview .era-stamp-icon')).toHaveCount(1);
	await card.getByRole('button', { name: 'Save changes' }).click();
	await expect(stamp(first)).toHaveCount(1);
	await expect(stamp(today)).toHaveCount(1);
	await expect(stamp(skipped)).toHaveCount(0);
	await expect(square(skipped)).toHaveAccessibleName(/Reading$/);
	await expect(stamp(unmarked)).toHaveCount(0);

	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	await expect(page).toHaveURL('/');
	await page.reload();
	await expect(stamp(today)).toHaveCount(1);
	await expect(stamp(skipped)).toHaveCount(0);
	await openAppearance();
	await expect(frequency).toHaveValue('7');
	await frequency.fill('1');
	await card.getByRole('button', { name: 'Save changes' }).click();
	await expect(stamp(skipped)).toHaveCount(1);
});
