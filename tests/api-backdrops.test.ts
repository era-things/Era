import { expect, test } from 'bun:test';
import { addDays } from '../src/lib/calendar';
import { backdropStays } from '../src/lib/backdrops';
import { currentEraDay } from '../src/lib/server/era-day';
import { apiTestClient } from './api-client-helper';

test('active backdrop auto-marks today and subsequent days, and clears active when today is cleared or switched', async () => {
	const { store, call } = apiTestClient();
	try {
		const today = currentEraDay().date;
		const tomorrow = addDays(today, 1);

		const createdA = await call('backdrops/berlin', 'PUT', {
			name: 'Berlin',
			description: '',
			archived: false,
			palette: 'blue',
			active: true
		});
		expect(createdA.status).toBe(200);
		expect(await createdA.json()).toMatchObject({ id: 'berlin', autoMarkedThrough: today });
		expect(store.read().backdropDays[today]).toBe('berlin');

		// Rolling forward to tomorrow fills tomorrow and advances autoMarkedThrough.
		store.markActiveBackdropDays(tomorrow);
		expect(store.read().backdropDays).toEqual({ [today]: 'berlin', [tomorrow]: 'berlin' });
		expect(store.read().backdrops[0].autoMarkedThrough).toBe(tomorrow);

		// Clearing today's backdrop leaves no active backdrop.
		expect(
			(await call('backdrops/days', 'PATCH', { backdropId: null, dates: [today] })).status
		).toBe(204);
		expect(store.read().backdropDays[today]).toBeUndefined();
		expect(store.read().backdrops[0].autoMarkedThrough).toBeUndefined();

		// Re-activating Berlin, then creating & activating Tokyo clears Berlin's active flag.
		await call('backdrops/berlin', 'PATCH', { active: true });
		expect(store.read().backdrops[0].autoMarkedThrough).toBe(today);
		expect(store.read().backdropDays[today]).toBe('berlin');

		await call('backdrops/tokyo', 'PUT', {
			name: 'Tokyo',
			description: '',
			archived: false,
			palette: '#e11d48',
			active: true
		});
		const backdrops = store.read().backdrops;
		expect(backdrops.find((b) => b.id === 'berlin')?.autoMarkedThrough).toBeUndefined();
		expect(backdrops.find((b) => b.id === 'tokyo')?.autoMarkedThrough).toBe(today);
		expect(store.read().backdropDays[today]).toBe('tokyo');

		// Switching today manually to Berlin clears Tokyo's active flag.
		await call('backdrops/days', 'PATCH', { backdropId: 'berlin', dates: [today] });
		expect(store.read().backdrops.every((b) => b.autoMarkedThrough === undefined)).toBe(true);
	} finally {
		store.db.close();
	}
});

test('backdrop days are exclusive, compute stays cleanly, and delete removes all assigned days', async () => {
	const { store, call } = apiTestClient();
	try {
		await call('backdrops/paris', 'PUT', {
			name: 'Paris',
			description: '',
			archived: false
		});
		await call('backdrops/rome', 'PUT', {
			name: 'Rome',
			description: '',
			archived: false
		});
		await call('backdrops/days', 'PATCH', {
			backdropId: 'paris',
			dates: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05']
		});
		await call('backdrops/days', 'PATCH', {
			backdropId: 'rome',
			dates: ['2026-11-02']
		});
		expect(store.read().backdropDays).toEqual({
			'2026-11-01': 'paris',
			'2026-11-02': 'rome',
			'2026-11-03': 'paris',
			'2026-11-05': 'paris'
		});
		expect(backdropStays(store.read().backdropDays, 'paris')).toEqual([
			{ start: '2026-11-05', end: '2026-11-05', days: 1 },
			{ start: '2026-11-03', end: '2026-11-03', days: 1 },
			{ start: '2026-11-01', end: '2026-11-01', days: 1 }
		]);

		expect((await call('backdrops/paris', 'DELETE')).status).toBe(204);
		expect((await call('backdrops/paris', 'DELETE')).status).toBe(204);
		expect((await call('backdrops/paris')).status).toBe(404);
		expect(store.read().backdropDays).toEqual({ '2026-11-02': 'rome' });
	} finally {
		store.db.close();
	}
});
