import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { DateKey } from '../../src/lib/calendar';
import type { CalendarData } from '../../src/lib/data-export';
import { WIDGETS } from '../../src/lib/widgets';

export async function fetchToday(request: APIRequestContext): Promise<DateKey> {
	const response = await request.get('/api/today');
	expect(response.ok(), `GET /api/today returned ${response.status()}`).toBe(true);
	return (await response.json()).date;
}

export async function gotoReady(page: Page, url: string) {
	await page.goto(url);
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
}

async function send(
	request: APIRequestContext,
	url: string,
	method: 'PUT' | 'DELETE' | 'POST',
	body?: unknown
) {
	const response = await request.fetch(url, {
		method,
		...(body === undefined ? {} : { data: body })
	});
	expect(response.ok(), `${method} ${url}: ${await response.text()}`).toBe(true);
}

export async function writeData(
	request: APIRequestContext,
	before: CalendarData,
	after: CalendarData
) {
	if (JSON.stringify(before) === JSON.stringify(after)) return;

	for (const era of before.eras) await send(request, `/api/eras/${era.id}`, 'DELETE');
	for (const location of before.locations)
		await send(request, `/api/locations/${location.id}`, 'DELETE');
	for (const measure of before.measures.definitions)
		await send(request, `/api/measures/${measure.id}`, 'DELETE');
	for (const reminder of before.reminders)
		await send(request, `/api/reminders/${reminder.id}`, 'DELETE');
	for (const day of Object.keys(before.emojis))
		await send(request, `/api/days/${day}/emoji`, 'PUT', { emoji: null });
	for (const day of Object.keys(before.dayIcons))
		await send(request, `/api/days/${day}/icon`, 'PUT', { icon: null });

	const widgetDays = new Set<string>([
		...Object.keys(before.automated),
		...Object.keys(before.notes),
		...Object.keys(before.nutrition),
		...Object.keys(before.time),
		...Object.keys(before.counters),
		...Object.keys(before.sleep)
	]);
	for (const day of widgetDays) {
		for (const { id } of WIDGETS)
			await send(request, `/api/days/${day}/widgets/${id}`, 'DELETE');
	}

	await send(request, '/api/data/import', 'POST', {
		app: 'Era',
		exportedAt: new Date().toISOString(),
		...after
	});
}

export async function seedData(request: APIRequestContext, data: CalendarData) {
	const response = await request.get('/api/data');
	expect(response.ok(), `GET /api/data returned ${response.status()}`).toBe(true);
	await writeData(request, await response.json(), data);
}
