import { createApiApp } from '../src/lib/server/api';
import { openCalendar } from '../src/lib/server/database';

export function apiTestClient() {
	const store = openCalendar(':memory:');
	const app = createApiApp(() => store);
	const call = (
		path: string,
		method = 'GET',
		body?: unknown,
		headers: Record<string, string> = {}
	) =>
		app.fetch(
			new Request(`http://era.test/api/${path}`, {
				method,
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
				headers: {
					...(body === undefined ? {} : { 'content-type': 'application/json' }),
					...headers
				}
			})
		);
	return { store, call };
}
