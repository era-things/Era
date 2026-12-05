import { test, expect } from './fixtures';
import { addDays, eraToday } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { createReminder } from '../../src/lib/reminders';
import { fetchToday, gotoReady, seedData } from './api-helpers';

test('saved edits refresh another tab and failed writes can be retried', async ({
	page,
	context,
	request
}) => {
	await request.patch('/api/widgets/reading', { data: { visibility: 'pinned' } });
	const other = await context.newPage();
	for (const tab of [page, other]) {
		await tab.goto('/today');
		await expect(tab.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	}
	const minutes = (tab: typeof page) =>
		tab
			.getByRole('complementary', { name: 'Today', exact: true })
			.getByRole('spinbutton', { name: 'Reading time minutes', exact: true });
	await minutes(page).fill('25');
	await minutes(page).press('Tab');
	await expect(minutes(other)).toHaveValue('25');

	let failNextWrite = true;
	await other.route('**/api/days/*/widgets/reading', async (route) => {
		if (route.request().method() === 'PUT' && failNextWrite) {
			failNextWrite = false;
			await route.fulfill({ status: 503, json: { error: { message: 'Temporary save failure' } } });
		} else await route.continue();
	});
	await minutes(other).fill('40');
	await minutes(other).press('Tab');
	await expect(other.getByRole('alert')).toContainText('Temporary save failure');
	await other.getByRole('button', { name: 'Retry', exact: true }).click();
	await expect(other.getByRole('alert')).toHaveCount(0);
	await expect(minutes(page)).toHaveValue('40');
	await other.close();
});

test('pushed updates preserve a draft for a different reminder', async ({ page, request }) => {
	const existing = createReminder('Existing reminder', eraToday());
	expect((await request.put('/api/reminders/' + existing.id, { data: existing })).ok()).toBe(true);
	await page.goto('/reminders');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const reminders = page.getByRole('tabpanel', { name: 'Reminders' });
	await reminders.getByText(existing.text, { exact: true }).click();
	const draft = reminders.getByRole('textbox', { name: 'Text', exact: true });
	await draft.fill('Draft in progress');

	const added = createReminder('Added remotely', eraToday());
	expect((await request.put('/api/reminders/' + added.id, { data: added })).ok()).toBe(true);
	await expect(reminders.getByText(added.text, { exact: true })).toBeVisible();
	await expect(draft).toHaveValue('Draft in progress');
});

test('era focus moves to one timeline, syncs to another tab, and survives reload', async ({
	page,
	context,
	request
}) => {
	const today = await fetchToday(request);
	await seedData(request, {
		...emptyCalendar(),
		eras: [
			{ id: 'project', name: 'Project', description: '', archived: false, linkedValue: 'none' },
			{
				id: 'training', name: 'Training', description: '', archived: false,
				linkedValue: 'none', autoMarkedThrough: today
			}
		],
		eraDays: {
			[addDays(today, -14)]: { project: { marked: true } },
			[addDays(today, -7)]: { training: { marked: true } },
			[addDays(today, -2)]: { project: { marked: true } }
		}
	});
	const other = await context.newPage();
	await gotoReady(other, '/eras');
	await gotoReady(page, '/eras');
	const chart = other.getByRole('region', { name: 'Era Gantt chart' });
	await expect(chart.getByRole('listitem')).toHaveCount(2);
	await expect(chart.locator('.gantt-focus')).toHaveCount(0);

	const stackTab = page.getByRole('tab', { name: 'Eras stack' });
	await stackTab.click();
	const stack = page.getByRole('tabpanel', { name: 'Eras stack' });
	const focus = (name: string) => stack.getByRole('article', { name, exact: true })
		.getByRole('checkbox', { name: 'Focus', exact: true });
	await focus('Project').check();
	await expect(chart.getByRole('listitem', { name: /^Project · In focus/ })).toHaveCount(1);
	await expect(chart.locator('.gantt-focus')).toHaveCount(1);

	await focus('Training').check();
	await expect(focus('Project')).not.toBeChecked();
	await expect(chart.getByRole('listitem', { name: /^Training · Active · In focus/ })).toHaveCount(1);
	await expect(chart.locator('.gantt-focus')).toHaveCount(1);

	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await stackTab.click();
	await expect(focus('Training')).toBeChecked();
	await focus('Training').uncheck();
	await expect(chart.locator('.gantt-focus')).toHaveCount(0);
	await expect(stack.getByRole('article', { name: 'Training' })
		.getByRole('checkbox', { name: 'Active', exact: true })).toBeChecked();
	await other.close();
});

test('crossing the day window reuses the timeline and shows remote reminder markers', async ({
	page,
	context,
	request
}) => {
	const today = eraToday();
	const target = addDays(today, 3);
	await request.put(`/api/days/${target}/widgets/note`, { data: { text: 'Next window' } });
	const other = await context.newPage();
	await other.goto('/today');
	await page.goto('/?day=' + today);
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const nextDay = page.getByRole('button', { name: 'Next day', exact: true });
	await nextDay.click();
	await nextDay.click();
	const details = page.waitForResponse((response) => {
		const url = new URL(response.url());
		return (
			url.pathname === '/api/calendar' &&
			url.searchParams.get('days')?.split(',').includes(target) === true
		);
	});
	await nextDay.click();
	const update = await (await details).json();
	expect(update).toMatchObject({ days: { notes: { [target]: 'Next window' } } });
	expect(update).not.toHaveProperty('base');
	await expect(page.getByRole('textbox', { name: 'Notes' })).toHaveText('Next window');

	const emoji = await other.request.put(`/api/days/${target}/emoji`, { data: { emoji: '⭐' } });
	expect(emoji.ok()).toBe(true);
	const dayEditor = page.getByRole('complementary', { name: 'Selected day' });
	await expect(dayEditor.getByRole('button', { name: 'Choose emoji' })).toHaveText('⭐');
	const cell = page.locator('#day-' + target);
	await expect(cell).not.toContainText('⭐');
	await expect(cell).not.toHaveAccessibleName(/⭐/);
	const reminder = {
		...createReminder('One day', target),
		overrideEmoji: true,
		leadDays: 'always'
	};
	expect((await other.request.put('/api/reminders/' + reminder.id, { data: reminder })).ok()).toBe(
		true
	);
	await expect(cell.locator('.day-reminder svg')).toBeVisible();
	await expect(cell).toHaveAccessibleName(/Reminder/);
	const preview = page.getByRole('group', { name: 'Day preview' });
	await expect(preview.locator('svg[aria-label="Reminder"]')).toBeVisible();
	await expect(preview).not.toContainText(/⭐|❗/);
	await other.close();
});

test('live widgets highlight changes and animate their rows and drawers', async ({
	page,
	request
}) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	expect(
		(await request.patch('/api/widgets/reading', { data: { visibility: 'with-data' } })).ok()
	).toBe(true);
	expect(
		(await request.patch('/api/widgets/nutrition', { data: { visibility: 'pinned' } })).ok()
	).toBe(true);
	await page.goto('/today');
	const main = page.getByRole('main');
	await expect(main).toHaveAttribute('aria-busy', 'false');
	await main.evaluate((element) => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (keyframes, options) {
			const animation = animate.call(this, keyframes, options);
			if (animation.id) {
				const key = `${animation.id}:${this.getAttribute('aria-label')}`;
				element.dataset.effects = (element.dataset.effects ?? '') + `|${key}|`;
			}
			return animation;
		};
		for (const type of ['introend', 'outroend']) {
			element.addEventListener(
				type,
				(event) => {
					const target = event.target as Element;
					const name = target.matches('.time-widget-row')
						? 'time'
						: target.getAttribute('aria-label');
					element.dataset.motion = (element.dataset.motion ?? '') + `|${type}:${name}|`;
				},
				true
			);
		}
	});
	const day = `/api/days/${eraToday()}/widgets`;
	const reading = `${day}/reading`;
	expect((await request.put(reading, { data: { durationMinutes: 25 } })).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-motion', /\|introend:time\|/);
	expect((await request.put(reading, { data: { durationMinutes: 30 } })).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-effects', /remote-value/);
	expect((await request.delete(reading)).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-motion', /\|outroend:time\|/);

	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	await today.getByRole('button', { name: '0 items', exact: true }).click();
	await expect(main).toHaveAttribute('data-motion', /\|introend:null\|/);
	const items = `${day}/nutrition/items`;
	const food = { quantity: 1, kcal: 125, protein: 0, fat: 0, carbs: 0 };
	expect((await request.put(`${items}/meal`, { data: { ...food, name: 'Meal' } })).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-motion', /\|introend:Nutrition items\|/);
	expect((await request.put(`${items}/snack`, { data: { ...food, name: 'Snack' } })).ok()).toBe(
		true
	);
	await expect(main).toHaveAttribute('data-motion', /\|introend:Snack\|/);
	await main.evaluate((element) => delete element.dataset.effects);
	expect((await request.delete(`${items}/meal`)).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-motion', /\|outroend:Meal\|/);
	await expect(main).toHaveAttribute('data-effects', /\|widget-reflow:Snack\|/);
	expect((await request.delete(`${items}/snack`)).ok()).toBe(true);
	await expect(main).toHaveAttribute('data-motion', /\|outroend:Nutrition items\|/);

	const gitHub = `/api/days/${eraToday()}/github-activity`;
	const totals = { commits: 1, additions: 20, deletions: 5 };
	expect(
		(
			await request.put(gitHub, { data: { ...totals, repositories: [{ ...totals, name: 'Era' }] } })
		).ok()
	).toBe(true);
	const gitHubWidget = today.getByRole('region', { name: 'GitHub activity' });
	const summary = gitHubWidget.locator('summary');
	const startsCollapsed = await summary.evaluate((element) => {
		const drawer = element.closest('details')!;
		const height = () => getComputedStyle(drawer, '::details-content').blockSize;
		const before = height();
		drawer.querySelector('summary')!.click();
		return drawer.open && before === '0px' && height() === '0px';
	});
	expect(startsCollapsed).toBe(true);
	await expect
		.poll(() =>
			summary.evaluate((element) =>
				parseFloat(getComputedStyle(element.closest('details')!, '::details-content').blockSize)
			)
		)
		.toBeGreaterThan(10);
	await summary.press('Enter');
	await expect(gitHubWidget.getByRole('list', { name: 'Updated repositories' })).toHaveCount(0);
});
