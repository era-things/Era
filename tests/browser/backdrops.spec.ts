import { addDays } from '../../src/lib/calendar';
import { emptyCalendar } from '../../src/lib/calendar-records';
import { fetchToday, gotoReady, seedData } from './api-helpers';
import { expect, test } from './fixtures';
import { dayBox, sampleViewportPixel } from './grid-helpers';

test('backdrops can be created, activated for today, assigned in ranges, rendered under grid gaps, and deleted', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [dayA, dayB] = [-2, -1].map((offset) => addDays(today, offset));
	await seedData(request, {
		...emptyCalendar(),
		eras: [{ id: 'reading', name: 'Reading', description: '', archived: false, linkedValue: 'none' }],
		eraDays: { [today]: { reading: { marked: true } } },
		backdrops: [{ id: 'home', name: 'Home', description: '', archived: false }]
	});
	await gotoReady(page, '/eras');

	const backdropTab = page.getByRole('tab', { name: 'Backdrops' });
	await backdropTab.click();
	const panel = page.getByRole('tabpanel', { name: 'Backdrops' });

	await panel.getByRole('button', { name: 'New backdrop' }).click();
	await panel.getByLabel('Name', { exact: true }).fill('Berlin');
	await panel.getByLabel('Custom hex color', { exact: true }).fill('#2563eb');
	await panel.getByRole('button', { name: 'Create backdrop' }).click();

	const berlin = panel.getByRole('article', { name: 'Berlin' });
	await expect(berlin).toBeVisible();
	await berlin.getByRole('checkbox', { name: 'Active' }).check();
	await expect(berlin.getByText('Auto-marks today & new days automatically')).toBeVisible();
	const todayBox = await dayBox(page, today);
	const gapX = todayBox.x + todayBox.width / 2;
	const gapY = todayBox.y - 2;
	await expect.poll(() => sampleViewportPixel(page, gapX, gapY)).not.toBeNull();

	await berlin.getByRole('button', { name: 'Mark date range' }).click();
	await berlin.getByLabel('From', { exact: true }).fill(dayA);
	await berlin.getByLabel('Through', { exact: true }).fill(dayB);
	await berlin.getByRole('button', { name: 'Set days', exact: true }).click();
	await expect(berlin.getByRole('button', { name: 'Days 3', exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Open day' }).click();
	const day = page.getByRole('complementary', { name: 'Selected day' });
	const backdrop = day.getByRole('group', { name: 'Day backdrop' });
	const options = backdrop.getByRole('group', { name: 'Choose backdrop' });
	const berlinPicker = backdrop.getByRole('button', { name: 'Change backdrop (Berlin)' });
	const homePicker = backdrop.getByRole('button', { name: 'Change backdrop (Home)' });
	const emptyPicker = backdrop.getByRole('button', { name: 'Backdrop', exact: true });
	const era = day.getByRole('link', { name: 'Reading' });
	await expect(berlinPicker).toBeVisible();
	const backdropBox = (await berlinPicker.boundingBox())!;
	const eraBox = (await era.boundingBox())!;
	expect(backdropBox.x + backdropBox.width).toBeLessThan(eraBox.x);
	expect(backdropBox.y + backdropBox.height / 2).toBeCloseTo(eraBox.y + eraBox.height / 2, 0);

	await berlinPicker.click();
	await options.getByRole('button', { name: 'Home' }).click();
	await expect(homePicker).toBeFocused();
	await homePicker.press('Enter');
	await options.getByRole('button', { name: 'Empty' }).click();
	await expect(emptyPicker).toBeFocused();
	await emptyPicker.press('Enter');
	await options.getByRole('button', { name: 'Berlin' }).click();
	await expect(berlinPicker).toBeVisible();
	await berlinPicker.click();
	await options.getByRole('button', { name: 'Empty' }).click();
	await expect(emptyPicker).toBeVisible();

	await backdropTab.click();
	await expect(berlin.getByRole('checkbox', { name: 'Active' })).not.toBeChecked();
	await berlin.getByRole('button', { name: 'Edit', exact: true }).click();
	await berlin.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(
		berlin.getByText('Are you sure you want to delete Berlin and clear all its days?')
	).toBeVisible();
	await berlin.getByRole('button', { name: 'Delete backdrop', exact: true }).click();
	await expect(berlin).toHaveCount(0);
	await expect.poll(() => sampleViewportPixel(page, gapX, gapY)).toBeNull();
});
