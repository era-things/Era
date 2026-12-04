import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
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
	await expect(square(low)).toHaveAttribute('data-era-state', 'marked');
	await expect(square(middle).locator('.era-marker')).toHaveCSS('--era-fill', / 50%/);
	await expect(square(high)).toHaveAttribute('data-era-state', 'bold');
	await square(middle).click();
	await page.getByRole('button', { name: 'Open day' }).click();
	await expect(tags.getByRole('link', { name: 'Training' })).toBeVisible();
	await expect(tags.locator('input')).toHaveCount(0);
	await value.fill('8');
	await value.press('Tab');
	await expect(square(middle).locator('.era-marker')).toHaveCSS('--era-fill', / 75%/);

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
	await expect(square(middle)).toHaveAttribute('data-era-state', 'marked');
	await checkbox.check();
	await expect(square(middle)).toHaveAttribute('data-era-state', 'bold');
	await checkbox.uncheck();
	await expect(square(middle)).toHaveAttribute('data-era-state', 'marked');
	await changeType('number');
	await expect(value).toHaveValue('8');
	await expect(checkbox).toHaveCount(0);
	await expect(square(middle).locator('.era-marker')).toHaveCSS('--era-fill', / 75%/);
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
	await page.getByRole('button', { name: 'Mark days' }).click();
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
	await expect(projectCard).toBeHidden();
	await stack.getByText('Archived (1)', { exact: true }).click();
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
	await expect(projectCard).toBeHidden();
	await stack.getByText('Archived (1)', { exact: true }).click();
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
	await expect(page.locator('#day-' + dayB)).not.toHaveAttribute('data-era-state');
	await expect
		.poll(async () => (await request.get('/api/eras/focus')).status())
		.toBe(404);
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await expect(stack.getByRole('article', { name: 'Focus' })).toHaveCount(0);
	await expect(page.locator('#day-' + dayB)).not.toHaveAttribute('data-era-state');
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).eraDays)
		.toEqual({ [dayA]: { keep: { marked: true } } });
});

test('eras support custom hex colors in editor and timeline display', async ({ page, request }) => {
	const today = await fetchToday(request);
	await gotoReady(page, '/eras');
	await page.getByRole('tab', { name: 'Eras stack' }).click();
	await page.getByRole('button', { name: 'New era' }).click();
	await page.getByLabel('Name', { exact: true }).fill('Sunset');
	const hexInput = page.getByLabel('Custom hex color', { exact: true });
	await hexInput.fill('#e11d48');
	await page.getByRole('button', { name: 'Create era' }).click();

	const card = page.getByRole('article', { name: 'Sunset' });
	await card.getByRole('button', { name: 'Mark date range' }).click();
	await card.getByRole('button', { name: 'Mark days', exact: true }).click();
	await expect(page.locator('#day-' + today + ' .era-marker')).toHaveCSS(
		'background-color',
		'rgb(212, 145, 160)'
	);
	await expect
		.poll(async () => (await (await request.get('/api/data')).json()).eras[0].palette)
		.toBe('#e11d48');
});
