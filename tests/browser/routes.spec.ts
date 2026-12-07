import { test, expect } from './fixtures';
import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { tileHasNonFillPixels } from './grid-helpers';

const views = [
	['Grid', '/'],
	['Eras', '/eras'],
	['Today', '/today'],
	['Layout', '/layout'],
	['Reminders', '/reminders'],
	['Settings', '/settings']
] as const;

test('each view opens directly and Today survives reload at its own URL', async ({ page }) => {
	for (const [label, path] of views) {
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
		await expect(page.getByRole('tab', { name: label, exact: true })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		if (label === 'Today') {
			await page.reload();
			await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
			await expect(page).toHaveURL(path);
			await expect(page.getByRole('tab', { name: label, exact: true })).toHaveAttribute(
				'aria-selected',
				'true'
			);
		}
		if (label === 'Grid') await expect(page.locator('.vertical-days')).toHaveAttribute('data-count', '100');
		else if (label === 'Eras') await expect(page.locator('.horizontal-days')).toHaveAttribute('data-count', '100');
		else await expect(page.locator('#timeline-panel')).toHaveCount(0);
	}
	expect((await page.request.get('/weekdays')).status()).toBe(404);
	expect((await page.request.get('/unknown-view')).status()).toBe(404);
	expect((await page.request.get('/%74oday')).status()).toBe(200);
});

test('Today advances at 04:00 in an open tab', async ({ page }) => {
	await page.clock.install({ time: new Date('2027-01-01T00:55:00Z') });
	await page.clock.pauseAt(new Date('2027-01-01T00:59:59Z'));
	await page.goto('/today');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	await expect(today.locator('time')).toHaveAttribute('datetime', '2026-12-31');
	await page.clock.runFor(999);
	await expect(today.locator('time')).toHaveAttribute('datetime', '2026-12-31');
	await page.clock.runFor(1);
	await expect(today.locator('time')).toHaveAttribute('datetime', '2027-01-01');
});

test('Today can choose and clear a day icon independently of its era', async ({ page, request }) => {
	const today = await fetchToday(request);
	const yesterday = addDays(today, -1);
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'reading', name: 'Reading', description: '', archived: false, linkedValue: 'none', icon: 'BookOpen' }],
		eraDays: { [today]: { reading: { marked: true } } },
		dayIcons: { [yesterday]: 'PersonCycling' }
	});
	await gotoReady(page, '/today');
	const todayPanel = page.getByRole('complementary', { name: 'Today', exact: true });
	const yesterdayPanel = page.getByRole('complementary', { name: 'Yesterday', exact: true });
	const todayIcon = todayPanel.getByRole('button', { name: 'Choose day icon' });
	const yesterdayIcon = yesterdayPanel.getByRole('button', { name: 'Choose day icon' });
	const dialog = page.getByRole('dialog', { name: 'Day icon' });
	await expect(todayIcon.locator('svg')).toHaveClass(/lucide-image-plus/);
	await expect(yesterdayIcon.locator('svg')).toHaveClass(/lucide-person-cycling/);
	const eraChip = todayPanel.getByRole('group', { name: 'Day eras' }).getByRole('link', { name: 'Reading' });
	const eraGlyph = eraChip.locator('svg');
	await expect(eraGlyph).toHaveClass(/lucide-book-open/);
	const iconBox = (await eraGlyph.boundingBox())!;
	const nameBox = (await eraChip.getByText('Reading', { exact: true }).boundingBox())!;
	expect(iconBox.x + iconBox.width).toBeLessThan(nameBox.x);
	expect(iconBox.y + iconBox.height / 2).toBeCloseTo(nameBox.y + nameBox.height / 2, 0);
	await expect(page.getByRole('button', { name: 'Choose emoji' })).toHaveCount(0);

	await todayIcon.click();
	const search = dialog.getByRole('combobox', { name: 'Search icons' });
	await expect(search).toBeFocused();
	await search.fill('dumbbell');
	await dialog.getByRole('option', { name: 'Dumbbell', exact: true }).click();
	await expect(todayIcon.locator('svg')).toHaveClass(/lucide-dumbbell/);
	await expect(yesterdayIcon.locator('svg')).toHaveClass(/lucide-person-cycling/);
	await expect.poll(async () => (await (await request.get(`/api/days/${today}/icon`)).json()).icon)
		.toBe('Dumbbell');

	await gotoReady(page, '/eras?era=reading');
	const dayTile = page.getByRole('list', { name: 'Linked days' }).locator('.history-tile');
	await expect(dayTile.locator('svg')).toHaveClass(/lucide-dumbbell/);
	const cell = page.locator(`#day-${today}`);
	await expect(cell).toHaveAccessibleName(/Dumbbell/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(true);
	await gotoReady(page, `/?day=${today}`);
	await expect(cell).toHaveAccessibleName(/Dumbbell/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(true);
	const gridPicker = page.getByRole('complementary', { name: 'Selected day' }).getByRole('button', { name: 'Choose day icon' });
	await gridPicker.click();
	await dialog.getByRole('button', { name: 'Clear icon', exact: true }).click();
	await expect(cell).not.toHaveAccessibleName(/Dumbbell/);
	await expect.poll(() => tileHasNonFillPixels(page, today, 'center')).toBe(false);
	await gotoReady(page, '/today');
	await expect(todayIcon.locator('svg')).toHaveClass(/lucide-image-plus/);
	await expect.poll(async () => (await (await request.get(`/api/days/${today}/icon`)).json()).icon)
		.toBeNull();
});

test('tab links create history entries and keyboard navigation follows the URL', async ({
	page
}) => {
	await page.goto('/');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	for (const [label, path] of views.slice(2)) {
		const tab = page.getByRole('tab', { name: label, exact: true });
		await expect(tab).toHaveAttribute('href', path);
		await tab.click();
		await expect(page).toHaveURL(path);
		await expect(tab).toHaveAttribute('aria-selected', 'true');
	}
	await page.goBack();
	await expect(page).toHaveURL('/reminders');
	await expect(page.getByRole('tab', { name: 'Reminders', exact: true })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await page.goForward();
	await expect(page).toHaveURL('/settings');
	const settings = page.getByRole('tab', { name: 'Settings', exact: true });
	await settings.focus();
	await settings.press('Home');
	await expect(page).toHaveURL('/eras');
	await expect(page.getByRole('tab', { name: 'Eras', exact: true })).toBeFocused();
	await page.getByRole('tab', { name: 'Eras', exact: true }).press('End');
	await expect(page).toHaveURL('/settings');
	const historyLength = await page.evaluate(() => history.length);
	await settings.click();
	expect(await page.evaluate(() => history.length)).toBe(historyLength);
});
