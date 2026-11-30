import { test, expect } from './fixtures';
import { eraToday } from '../../src/lib/calendar';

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
