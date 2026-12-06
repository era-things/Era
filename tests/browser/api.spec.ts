import { test, expect } from './fixtures';
import { addDays, eraToday } from '../../src/lib/calendar';
import { fetchToday, gotoReady } from './api-helpers';
import { clickDay } from './grid-helpers';

test('the HTTP adapter uses resource methods and validates JSON on matched writes', async ({
	request
}) => {
	const head = await request.head('/api/events');
	expect(head.status()).toBe(200);
	expect(head.headers()['content-type']).toBe('text/event-stream');
	expect(await head.text()).toBe('');

	const options = await request.fetch('/api/measures', {
		method: 'OPTIONS',
		headers: { origin: 'https://example.com' }
	});
	expect(options.status()).toBe(405);
	expect(options.headers().allow).toBe('GET, HEAD, POST');
	expect(await options.json()).toMatchObject({ error: { code: 'method_not_allowed' } });

	const malformed = { data: Buffer.from('{'), headers: { 'content-type': 'application/json' } };
	const mismatch = await request.put('/api/events', malformed);
	expect(mismatch.status()).toBe(405);
	expect(mismatch.headers().allow).toBe('GET, HEAD');
	const missing = await request.post('/api/unknown-resource', malformed);
	expect(missing.status()).toBe(404);
	expect(await missing.json()).toMatchObject({ error: { code: 'not_found' } });

	const mediaType = await request.post('/api/measures', {
		data: '{}',
		headers: { 'content-type': 'text/plain' }
	});
	expect(mediaType.status()).toBe(415);
	expect(await mediaType.json()).toMatchObject({ error: { code: 'unsupported_media_type' } });
	const invalidJson = await request.post('/api/measures', malformed);
	expect(invalidJson.status()).toBe(400);
	expect(await invalidJson.json()).toMatchObject({
		error: { code: 'invalid_json', field: 'body' }
	});
});

test('an HTTP agent can discover widgets, create a measure, and populate values visible in the app', async ({
	page,
	request
}) => {
	const definitions = await (await request.get('/api/widgets')).json();
	expect(definitions.widgets.some((item: { id: string }) => item.id === 'reading')).toBe(true);
	expect(
		(await request.patch('/api/widgets/reading', { data: { visibility: 'pinned' } })).ok()
	).toBe(true);
	const date = eraToday();
	const url = `/api/days/${date}/widgets/reading`;
	const crossSite = await request.delete(url, { headers: { origin: 'https://example.com' } });
	expect(crossSite.status()).toBe(403);
	expect((await crossSite.json()).error.code).toBe('cross_site_request');
	expect((await request.put(url, { data: { durationMinutes: 45 } })).ok()).toBe(true);
	const measure = { id: 'api-water', name: 'API water', type: 'uint', palette: 'blue' };
	expect((await request.post('/api/measures', { data: measure })).status()).toBe(201);
	expect(
		(await request.put(`/api/days/${date}/measures/api-water`, { data: { value: 4 } })).ok()
	).toBe(true);
	await page.goto('/today');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	await expect(
		today.getByRole('spinbutton', { name: 'Reading time minutes', exact: true })
	).toHaveValue('45');
	await expect(today.getByRole('spinbutton', { name: 'API water', exact: true })).toHaveValue('4');
	const seen: string[] = [];
	page.on('request', (req) => {
		if (req.method() !== 'GET' && req.url().includes('/api/'))
			seen.push(new URL(req.url()).pathname);
	});
	const hours = today.getByRole('spinbutton', { name: 'Reading time hours', exact: true });
	await hours.fill('1');
	await hours.press('Tab');
	await expect
		.poll(async () => (await (await request.get(url)).json()).value.durationMinutes)
		.toBe(105);
	expect(seen).toContain(url);
	expect((await request.delete(`/api/days/${date}/measures/api-water`)).status()).toBe(204);
	expect((await request.delete('/api/measures/api-water')).status()).toBe(204);
	expect((await request.delete(url)).status()).toBe(204);
});

test('external writes remain hidden until the widget is restored', async ({ page, request }) => {
	await request.patch('/api/widgets/gym', { data: { visibility: 'hidden' } });
	const url = `/api/days/${eraToday()}/widgets/gym/automated`;
	expect((await request.put(url, { data: { durationMinutes: 60 } })).status()).toBe(204);
	await page.goto('/today');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	const hours = today.getByRole('spinbutton', { name: 'Gym time hours', exact: true });
	await expect(hours).toHaveCount(0);
	await page.getByRole('tab', { name: 'Layout', exact: true }).click();
	await page.getByText('Hidden widgets', { exact: false }).click();
	await page.getByRole('button', { name: 'Restore Gym time', exact: true }).click();
	await expect
		.poll(async () => (await (await request.get('/api/widgets/gym')).json()).settings.visibility)
		.toBe('available');
	await page.getByRole('tab', { name: 'Today', exact: true }).click();
	await expect(hours).toHaveValue('1');
});

test('an era uses one linked value and follows existing widget updates', async ({ page, request }) => {
	const date = await fetchToday(request);
	const yesterday = addDays(date, -1);
	const earlier = addDays(date, -2);
	const unbounded = addDays(date, -3);
	const era = '/api/eras/training';
	const widget = `/api/days/${date}/widgets/weight`;
	const activity = `/api/days/${yesterday}/github-activity`;
	const created = await request.put(era, {
		data: { name: 'Training', description: '', archived: false, linkedValue: 'number' }
	});
	expect(created.status()).toBe(200);
	expect((await request.patch(era + '/days', {
		data: { mark: [date, yesterday, unbounded] }
	})).status()).toBe(204);
	const ownValue = await request.put(`/api/days/${date}/eras/training/values/number`, {
		data: { value: 12 }
	});
	expect(ownValue.status()).toBe(204);
	expect((await request.put(widget, { data: { value: 72.5 } })).status()).toBe(200);
	const earlierWeight = await request.put(`/api/days/${earlier}/widgets/weight`, {
		data: { value: 70.5 }
	});
	expect(earlierWeight.status()).toBe(200);

	await gotoReady(page, '/eras?era=training');
	const card = page.getByRole('article', { name: 'Training' });
	const tiles = card.getByRole('list', { name: 'Linked days' });
	const todayTile = tiles.locator(`a[href$="&day=${date}"]`);
	const earlierTile = tiles.locator(`a[href$="&day=${yesterday}"]`);
	const unboundedTile = tiles.locator(`a[href$="&day=${unbounded}"]`);
	await expect(todayTile).toHaveAccessibleName(/· 12$/);
	const choose = async (value: string) => {
		await card.getByRole('button', { name: 'Edit', exact: true }).click();
		await card.getByRole('combobox', { name: 'Linked value', exact: true }).selectOption(value);
		await card.getByRole('button', { name: 'Save changes', exact: true }).click();
	};
	await choose('weight');
	await expect(todayTile).toHaveAccessibleName(/Weight 72\.5 kg$/);
	await expect(earlierTile).toHaveAccessibleName(/Weight 71\.5 kg, estimated$/);
	await expect(page.locator(`#day-${date}`)).toHaveAccessibleName(/Training \(Weight 72\.5 kg\)$/);
	await clickDay(page, yesterday);
	await expect(page.locator(`#day-${yesterday}`)).toHaveAccessibleName(
		/Training \(Weight 71\.5 kg, estimated\)$/
	);
	await expect(unboundedTile).not.toHaveAccessibleName(/Weight/);
	const blankColor = await unboundedTile.evaluate((tile) => getComputedStyle(tile).backgroundColor);
	await expect(earlierTile).not.toHaveCSS('background-color', blankColor);
	expect((await request.put(widget + '/automated', { data: { value: 73.25 } })).status()).toBe(204);
	await expect(todayTile).toHaveAccessibleName(/Weight 73\.25 kg$/);
	await expect(earlierTile).toHaveAccessibleName(/Weight 71\.9 kg, estimated$/);
	await expect(page.locator(`#day-${yesterday}`)).toHaveAccessibleName(
		/Training \(Weight 71\.9 kg, estimated\)$/
	);

	await choose('github-commits');
	expect((await request.put(activity, { data: { commits: 0, additions: 4, deletions: 2 } })).status()).toBe(204);
	await expect(earlierTile).toHaveAccessibleName(/GitHub commits 0$/);
	await expect(page.locator(`#day-${yesterday}`)).toHaveAccessibleName(/Training \(GitHub commits 0\)$/);
	const trends = page.getByRole('navigation', { name: 'Chart trend sources' });
	await trends.locator('button[aria-expanded]').click();
	const sources = page.getByRole('group', { name: 'Visible trend sources' });
	await expect(sources.getByRole('button', { name: 'Training', exact: true })).toHaveCount(0);
	await expect(sources.getByRole('button', { name: 'Weight', exact: true })).toBeVisible();
	await gotoReady(page, '/eras?era=training');
	await expect(earlierTile).toHaveAccessibleName(/GitHub commits 0$/);

	await choose('number');
	await expect(todayTile).toHaveAccessibleName(/· 12$/);
});

test('the dashboard shows the latest sync while Era preserves manual entries', async ({
	page,
	request
}) => {
	const url = `/api/days/${eraToday()}/widgets/phone`;
	const report = async (durationMinutes: number) =>
		request.put(`${url}/automated`, { data: { durationMinutes } });
	expect((await request.put(url, { data: { durationMinutes: 180 } })).ok()).toBe(true);
	await page.goto('/today');
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
	const today = page.getByRole('complementary', { name: 'Today', exact: true });
	const minutes = today.getByRole('spinbutton', { name: 'Phone screen time minutes', exact: true });
	await expect(minutes).toHaveValue('00');
	await expect(minutes).toBeEditable();
	expect((await report(222)).status()).toBe(204);
	await expect(minutes).toHaveValue('42');
	await expect(minutes).not.toBeEditable();
	expect((await report(230)).status()).toBe(204);
	await expect(minutes).toHaveValue('50');
	await expect(today.getByRole('button', { name: 'Use synced value', exact: true })).toHaveCount(0);
	expect(await (await request.get(url)).json()).toMatchObject({
		source: 'automated',
		value: { durationMinutes: 230 },
		manualValue: { durationMinutes: 180 }
	});
});
