import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { apiRequests } from '../../src/lib/api-client';
import type { DateKey } from '../../src/lib/calendar';
import type { CalendarData } from '../../src/lib/data-export';

export async function fetchToday(request: APIRequestContext): Promise<DateKey> {
	const response = await request.get('/api/today');
	expect(response.ok(), `GET /api/today returned ${response.status()}`).toBe(true);
	return (await response.json()).date;
}

export async function gotoReady(page: Page, url: string) {
	await page.goto(url);
	await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
}

export async function writeData(
	request: APIRequestContext,
	before: CalendarData,
	after: CalendarData
) {
	for (const edit of apiRequests(before, after)) {
		const response = await request.fetch(edit.url, {
			method: edit.method,
			...(edit.body === undefined ? {} : { data: edit.body })
		});
		expect(response.ok(), `${edit.method} ${edit.url}: ${await response.text()}`).toBe(true);
	}
}

export async function seedData(request: APIRequestContext, data: CalendarData) {
	const response = await request.get('/api/data');
	expect(response.ok(), `GET /api/data returned ${response.status()}`).toBe(true);
	await writeData(request, await response.json(), data);
}
