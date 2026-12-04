import { expect, test } from 'bun:test';
import { addDays } from '../src/lib/calendar';
import { locationStays } from '../src/lib/locations';
import { currentEraDay } from '../src/lib/server/era-day';
import { apiTestClient } from './api-client-helper';

test('active location auto-marks today and subsequent days, and clears active when today is cleared or switched', async () => {
	const { store, call } = apiTestClient();
	try {
		const today = currentEraDay().date;
		const tomorrow = addDays(today, 1);

		const createdA = await call('locations/berlin', 'PUT', {
			name: 'Berlin',
			description: '',
			archived: false,
			palette: 'blue',
			active: true
		});
		expect(createdA.status).toBe(200);
		expect(await createdA.json()).toMatchObject({ id: 'berlin', autoMarkedThrough: today });
		expect(store.read().locationDays[today]).toBe('berlin');

		// Rolling forward to tomorrow fills tomorrow and advances autoMarkedThrough.
		store.markActiveLocationDays(tomorrow);
		expect(store.read().locationDays).toEqual({ [today]: 'berlin', [tomorrow]: 'berlin' });
		expect(store.read().locations[0].autoMarkedThrough).toBe(tomorrow);

		// Clearing today's location leaves no active location.
		expect(
			(await call('locations/days', 'PATCH', { locationId: null, dates: [today] })).status
		).toBe(204);
		expect(store.read().locationDays[today]).toBeUndefined();
		expect(store.read().locations[0].autoMarkedThrough).toBeUndefined();

		// Re-activating Berlin, then creating & activating Tokyo clears Berlin's active flag.
		await call('locations/berlin', 'PATCH', { active: true });
		expect(store.read().locations[0].autoMarkedThrough).toBe(today);
		expect(store.read().locationDays[today]).toBe('berlin');

		await call('locations/tokyo', 'PUT', {
			name: 'Tokyo',
			description: '',
			archived: false,
			palette: '#e11d48',
			active: true
		});
		const locations = store.read().locations;
		expect(locations.find((l) => l.id === 'berlin')?.autoMarkedThrough).toBeUndefined();
		expect(locations.find((l) => l.id === 'tokyo')?.autoMarkedThrough).toBe(today);
		expect(store.read().locationDays[today]).toBe('tokyo');

		// Switching today manually to Berlin clears Tokyo's active flag.
		await call('locations/days', 'PATCH', { locationId: 'berlin', dates: [today] });
		expect(store.read().locations.every((l) => l.autoMarkedThrough === undefined)).toBe(true);
	} finally {
		store.db.close();
	}
});

test('location days are exclusive, compute stays cleanly, and delete removes all assigned days', async () => {
	const { store, call } = apiTestClient();
	try {
		await call('locations/paris', 'PUT', {
			name: 'Paris',
			description: '',
			archived: false
		});
		await call('locations/rome', 'PUT', {
			name: 'Rome',
			description: '',
			archived: false
		});
		await call('locations/days', 'PATCH', {
			locationId: 'paris',
			dates: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05']
		});
		await call('locations/days', 'PATCH', {
			locationId: 'rome',
			dates: ['2026-11-02']
		});
		expect(store.read().locationDays).toEqual({
			'2026-11-01': 'paris',
			'2026-11-02': 'rome',
			'2026-11-03': 'paris',
			'2026-11-05': 'paris'
		});
		expect(locationStays(store.read().locationDays, 'paris')).toEqual([
			{ start: '2026-11-05', end: '2026-11-05', days: 1 },
			{ start: '2026-11-03', end: '2026-11-03', days: 1 },
			{ start: '2026-11-01', end: '2026-11-01', days: 1 }
		]);

		expect((await call('locations/paris', 'DELETE')).status).toBe(204);
		expect((await call('locations/paris', 'DELETE')).status).toBe(204);
		expect((await call('locations/paris')).status).toBe(404);
		expect(store.read().locationDays).toEqual({ '2026-11-02': 'rome' });
	} finally {
		store.db.close();
	}
});
