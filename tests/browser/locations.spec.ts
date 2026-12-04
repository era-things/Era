import { addDays } from '../../src/lib/calendar';
import { fetchToday, gotoReady } from './api-helpers';
import { expect, test } from './fixtures';

test('locations can be created, activated for today, assigned in ranges, rendered under grid gaps, and deleted', async ({
	page,
	request
}) => {
	const today = await fetchToday(request);
	const [dayA, dayB] = [-2, -1].map((offset) => addDays(today, offset));
	await gotoReady(page, '/eras');

	const locTab = page.getByRole('tab', { name: 'Locations stack' });
	await locTab.click();
	const panel = page.getByRole('tabpanel', { name: 'Locations stack' });

	await panel.getByRole('button', { name: 'New location' }).click();
	await panel.getByLabel('Name', { exact: true }).fill('Berlin');
	await panel.getByLabel('Custom hex color', { exact: true }).fill('#2563eb');
	await panel.getByRole('button', { name: 'Create location' }).click();

	const berlin = panel.getByRole('article', { name: 'Berlin' });
	await expect(berlin).toBeVisible();
	await berlin.getByRole('checkbox', { name: 'Active' }).check();
	await expect(berlin.getByText('Auto-marks today & new days automatically')).toBeVisible();
	const locationFill = page.locator('svg.location-layer path');
	await expect(locationFill).toHaveCount(1);
	await expect(locationFill).toHaveCSS('stroke', 'none');

	await berlin.getByRole('button', { name: 'Mark date range' }).click();
	await berlin.getByLabel('From', { exact: true }).fill(dayA);
	await berlin.getByLabel('Through', { exact: true }).fill(dayB);
	await berlin.getByRole('button', { name: 'Set days', exact: true }).click();
	await expect(berlin.getByRole('button', { name: 'Days 3', exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Open day' }).click();
	const day = page.getByRole('complementary', { name: 'Selected day' });
	await expect(day.getByRole('group', { name: 'Day location' })).toContainText('Berlin');
	await day.getByRole('button', { name: 'Clear Berlin' }).click();
	await expect(day.getByRole('group', { name: 'Day location' })).not.toContainText('Berlin');

	await locTab.click();
	await expect(berlin.getByRole('checkbox', { name: 'Active' })).not.toBeChecked();
	await berlin.getByRole('button', { name: 'Edit', exact: true }).click();
	await berlin.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(
		berlin.getByText('Are you sure you want to delete Berlin and clear all its days?')
	).toBeVisible();
	await berlin.getByRole('button', { name: 'Delete location', exact: true }).click();
	await expect(berlin).toHaveCount(0);
	await expect(page.locator('svg.location-layer')).toHaveCount(0);
});
