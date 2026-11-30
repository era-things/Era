import { writeData } from './api-helpers';
import { addDays, eraToday } from '../../src/lib/calendar';
import { setWidgetSettings } from '../../src/lib/widgets';
import { test, expect, pinWidget, widgetVisibility } from './fixtures';

test('nutrition rows support inline editing, persistence and quantity deletion', async ({
	page, request
}) => {
	await page.goto('/layout');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await pinWidget(page, 'Nutrition');
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	const itemToggle = today.getByRole('button', { name: '0 items', exact: true });
	await expect(itemToggle).toHaveAttribute('aria-expanded', 'false');
	await itemToggle.click();
	await expect(itemToggle).toHaveAttribute('aria-expanded', 'true');
	await itemToggle.press('Space');
	await expect(itemToggle).toHaveAttribute('aria-expanded', 'false');
	await itemToggle.press('Enter');
	await expect(itemToggle).toHaveAttribute('aria-expanded', 'true');
	await today.getByRole('button', { name: 'Add item', exact: true }).click();
	const name = today.getByRole('textbox', { name: 'Name of new item', exact: true });
	await expect(name).toBeFocused();
	await name.fill('Lunch');
	await name.press('Enter');
	const kcal = today.getByRole('spinbutton', { name: 'kcal of Lunch', exact: true });
	await kcal.fill('100');
	await kcal.press('Tab');
	const protein = today.getByRole('spinbutton', { name: 'Protein of Lunch', exact: true });
	await protein.fill('12.5');
	await protein.press('Enter');
	await expect(protein).toHaveValue('13');
	await protein.focus();
	await expect(protein).toHaveValue('12.5');
	await kcal.fill('999');
	await kcal.press('Escape');
	await expect(kcal).toHaveValue('100');
	await protein.fill('-1');
	await protein.press('Tab');
	await expect(protein).toHaveValue('13');
	const totals = today.locator('dl[aria-label="Day nutrition totals"]');
	await expect(totals).toContainText('100');
	const quantity = today.getByRole('button', { name: /Quantity of Lunch, currently/ });
	await quantity.click();
	await today.getByRole('button', { name: 'Increase quantity of Lunch', exact: true }).click();
	await expect(quantity).toHaveText('×2');
	await expect(kcal).toHaveValue('100');
	await expect(totals).toContainText('200');
	const controls = today.getByRole('group', { name: 'Quantity controls for Lunch' });
	await expect(controls).toBeVisible();
	await totals.click();
	await expect(controls).toHaveCount(0);
	await expect(quantity).toHaveAttribute('aria-expanded', 'false');
	await quantity.click();
	await quantity.press('Tab');
	await expect(
		today.getByRole('button', { name: 'Decrease quantity of Lunch', exact: true })
	).toBeFocused();
	await expect(controls).toBeVisible();
	await page.keyboard.press('Tab');
	await expect(
		today.getByRole('button', { name: 'Increase quantity of Lunch', exact: true })
	).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(today.getByRole('textbox', { name: 'Name of Lunch', exact: true })).toBeFocused();
	await expect(controls).toHaveCount(0);

	await quantity.dblclick();
	const editQuantity = today.getByRole('textbox', { name: 'Edit quantity of Lunch', exact: true });
	await expect(editQuantity).toBeFocused();
	await editQuantity.fill('2.351');
	await editQuantity.press('Enter');
	await expect(quantity).toBeFocused();
	await expect(quantity).toHaveText('×2');
	await quantity.press('F2');
	await editQuantity.fill('4');
	await editQuantity.press('Escape');
	await expect(quantity).toHaveText('×2');
	await quantity.dblclick();
	await editQuantity.fill('2.35');
	const items = `/api/days/${eraToday()}/widgets/nutrition/items`;
	const external = { name: 'Snack', quantity: 1, kcal: 125, protein: 0, fat: 0, carbs: 0 };
	expect((await request.put(`${items}/snack`, { data: external })).ok()).toBe(true);
	const save = page.waitForResponse((response) =>
		new URL(response.url()).pathname === items &&
		response.request().method() === 'PATCH'
	);
	await editQuantity.press('Tab');
	const saved = await save;
	expect(saved.ok()).toBe(true);
	expect(saved.request().postDataJSON()).toEqual({
		changes: [{ op: 'patch', id: expect.any(String), fields: { quantity: 2.35 } }]
	});
	await expect(quantity).toHaveText('×2.35');
	await expect(totals).toContainText('360');
	await expect(totals).toContainText('29');
	await expect(kcal).toHaveValue('100');
	const list = await (await request.get(items)).json();
	expect(list.items).toContainEqual({ ...external, id: 'snack' });
	expect(list.items).toContainEqual(expect.objectContaining({ name: 'Lunch', protein: 12.5 }));
	expect((await request.delete(`${items}/snack`)).status()).toBe(204);
	await expect(totals).toContainText('235');

	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await today.getByRole('button', { name: '1 item', exact: true }).click();
	await expect(kcal).toHaveValue('100');
	await expect(quantity).toHaveText('×2.35');
	await expect(today.getByRole('columnheader', { name: 'Protein', exact: true })).toBeVisible();
	await page.getByRole('tab', { name: 'Layout', exact: true }).click();
	await widgetVisibility(page, 'Nutrition').click();
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	await expect(today.getByRole('button', { name: '1 item', exact: true })).toBeVisible();
	await page.getByRole('tab', { name: 'Layout', exact: true }).click();
	await pinWidget(page, 'Nutrition');
	await page.getByRole('tab', { name: 'Grid', exact: true }).click();
	const selected = page.getByRole('complementary', { name: 'Selected day', exact: true });
	await selected.getByRole('button', { name: '1 item', exact: true }).click();
	await expect(
		selected.getByRole('spinbutton', { name: 'kcal of Lunch', exact: true })
	).toHaveValue('100');
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	await today.getByRole('button', { name: '1 item', exact: true }).click();
	await quantity.click();
	await today.getByRole('button', { name: 'Decrease quantity of Lunch', exact: true }).click();
	await expect(quantity).toHaveText('×1.35');
	await today.getByRole('button', { name: 'Decrease quantity of Lunch', exact: true }).click();
	await expect(quantity).toHaveText('×0.35');
	await expect(kcal).toHaveValue('100');
	await today.getByRole('button', { name: 'Remove Lunch', exact: true }).click();
	await expect(today.getByRole('button', { name: '0 items', exact: true })).toBeVisible();
	await expect(totals).not.toContainText('100');
});

test('copy a previous nutrition item without crypto.randomUUID', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(crypto, 'randomUUID', { value: undefined });
	});
	{
		const today = eraToday();
		const key = (offset: number) => addDays(today, offset);
		const item = {
			id: 'source',
			name: 'Porridge',
			quantity: 3,
			kcal: 249.6,
			protein: 12,
			fat: 6,
			carbs: 35.496
		};
		const before = await (await page.request.get('/api/data')).json();
		const next = {
			...before,
			layout: setWidgetSettings(before.layout, 'nutrition', { visibility: 'pinned' }),
			nutrition: {
				[key(-2)]: [{ ...item, id: 'older', quantity: 2 }],
				[key(-1)]: [item],
				[key(1)]: [{ ...item, id: 'future', name: 'Future food' }]
			}
		};
		await writeData(page.request, before, next);
	}
	await page.goto('/today');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	await today.getByRole('button', { name: '0 items', exact: true }).click();
	const history = today.getByRole('button', { name: 'Add previous item', exact: true });
	await history.click();
	const menu = today.getByRole('dialog', { name: 'Previous nutrition items' });
	await expect(menu.getByRole('button')).toHaveCount(1);
	const search = menu.getByRole('searchbox', { name: 'Find previous item' });
	await search.fill('other');
	await expect(menu).toContainText('No matching items');
	await search.fill('porr');
	await expect(menu.getByRole('button', { name: /Porridge/ })).toContainText('250 kcal');
	await menu.getByRole('button', { name: /Porridge/ }).click();
	await expect(menu).toHaveCount(0);
	await expect(
		today.getByRole('button', { name: 'Quantity of Porridge, currently 1', exact: true })
	).toBeVisible();
	await expect(today.locator('dl[aria-label="Day nutrition totals"] dd')).toHaveText([
		'250', '12', '6', '35'
	]);
	for (const [label, value] of [
		['kcal', '250'],
		['Protein', '12'],
		['Fat', '6'],
		['Carbs', '35']
	]) {
		await expect(
			today.getByRole('spinbutton', { name: `${label} of Porridge`, exact: true })
		).toHaveValue(value);
	}
	const days = (await (await page.request.get('/api/data')).json()).nutrition;
	const copied = Object.values(days)
		.flat()
		.find(
			(item: any) => item.id !== 'source' && item.id !== 'older' && item.id !== 'future'
		) as any;
	expect(copied.id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
	expect(copied.quantity).toBe(1);
	expect(copied.kcal).toBe(249.6);
	expect(days[Object.keys(days).sort()[1]][0].quantity).toBe(3);
	await history.click();
	await today.getByRole('heading', { name: 'Nutrition', exact: true }).click();
	await expect(menu).toHaveCount(0);
	await history.click();
	await search.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(history).toBeFocused();
	await page.reload();
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	await today.getByRole('button', { name: '1 item', exact: true }).click();
	await expect(
		today.getByRole('spinbutton', { name: 'kcal of Porridge', exact: true })
	).toHaveValue('250');
});
