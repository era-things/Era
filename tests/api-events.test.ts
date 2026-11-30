import { expect, mock, test } from 'bun:test';
import { createApiApp } from '../src/lib/server/api';
import { openCalendar } from '../src/lib/server/database';

test('revision streams release their subscriptions when stalled, cancelled, or aborted', async () => {
	const store = openCalendar(':memory:');
	const disconnected = new AbortController();
	const unsubscribed = mock(() => {});
	const app = createApiApp(() => ({
		...store,
		subscribe(listener) {
			const unsubscribe = store.subscribe(listener);
			return () => {
				unsubscribe();
				unsubscribed();
			};
		}
	}));
	const connect = () => app.request('/api/events', { signal: disconnected.signal });
	const event = () => `data: ${store.revision()}\n\n`;
	const writeNote = (text: string) =>
		store.updateDay('2026-11-17', (data) => ({ ...data, notes: { '2026-11-17': text } }));
	try {
		const stalled = await connect();
		const initial = event();
		writeNote('First update');
		const next = event();
		writeNote('Second update');
		writeNote('Third update');
		expect(unsubscribed).toHaveBeenCalledTimes(1);
		expect(await stalled.text()).toBe(initial + next);

		const recovered = await connect();
		const reader = recovered.body!.getReader();
		expect(new TextDecoder().decode((await reader.read()).value)).toBe(event());
		await reader.cancel();
		expect(unsubscribed).toHaveBeenCalledTimes(2);

		const aborted = await connect();
		disconnected.abort();
		expect(unsubscribed).toHaveBeenCalledTimes(3);
		expect(await aborted.text()).toBe(event());
	} finally {
		disconnected.abort();
		store.db.close();
	}
});
