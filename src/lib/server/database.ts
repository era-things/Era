import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as v from 'valibot';
import type { CalendarData } from '../data-export';
import { addDays, type DateKey } from '../calendar';
import { calendarDataSchema, decode, records } from '../calendar-records';
import type { Era } from '../eras';
import { currentEraDay } from './era-day';

export function validate(data: unknown): asserts data is CalendarData {
	if (!v.safeParse(calendarDataSchema, data).success) throw new Error('Invalid calendar data');
}

export function openCalendar(path = process.env.ERA_DB ?? 'data/era.sqlite') {
	if (dirname(path) !== '.') mkdirSync(dirname(path), { recursive: true });
	const db = new Database(path, { create: true });
	db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
	db.transaction(() => {
		const { user_version: version } = db.query('PRAGMA user_version').get() as {
			user_version: number;
		};
		if (version === 0) {
			db.exec(
				'CREATE TABLE records (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value))); PRAGMA user_version=4'
			);
		} else if (version !== 4) throw new Error('Unknown database version');
	}).immediate();

	const list = db.query<{ key: string; value: string }, []>(
		'SELECT key,value FROM records ORDER BY rowid'
	);
	const put = db.query(
		'INSERT INTO records(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
	);
	const remove = db.query('DELETE FROM records WHERE key=?');
	const dueEras = db.query<{ key: string; value: string }, [DateKey]>(
		`SELECT key,value FROM records
		 WHERE key LIKE '["era",%' AND json_extract(value, '$.autoMarkedThrough') < ?`
	);
	const markDay = db.query(
		'INSERT INTO records(key,value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING'
	);
	const read = () => decode(list.all());
	const listeners = new Set<() => void>();
	const totalChanges = db.query<{ count: number }, []>('SELECT total_changes() AS count');

	function commit<T>(write: () => T): T {
		// A nested write belongs to the outer transaction's notification.
		if (!listeners.size || db.inTransaction) return write();
		const before = totalChanges.get()!.count;
		const result = write();
		if (totalChanges.get()!.count !== before) {
			for (const listener of listeners) listener();
		}
		return result;
	}

	// API callers mutate the latest state under one write lock; no client versions.
	const update = db.transaction((mutate: (data: CalendarData) => CalendarData) => {
		const current = read();
		const before = records(current);
		const next = mutate(current);
		validate(next);
		const after = records(next);
		for (const key of before.keys()) if (!after.has(key)) remove.run(key);
		for (const [key, value] of after) if (before.get(key) !== value) put.run(key, value);
		return next;
	});

	const markActiveEraDays = db.transaction((today: DateKey) => {
		for (const { key, value } of dueEras.all(today)) {
			const era = JSON.parse(value) as Era;
			let date = era.autoMarkedThrough!;
			while (date < today) {
				date = addDays(date, 1);
				markDay.run(JSON.stringify(['era-mark', date, era.id]), 'true');
			}
			put.run(key, JSON.stringify({ ...era, autoMarkedThrough: today }));
		}
	});

	return {
		db,
		read,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		update: (mutate: (data: CalendarData) => CalendarData) =>
			commit(() => update.immediate(mutate)),
		markActiveEraDays: (today: DateKey) => commit(() => markActiveEraDays.immediate(today)),
		transaction: <T>(write: () => T): T => commit(() => db.transaction(write).immediate())
	};
}

let connection: ReturnType<typeof openCalendar>;
let lastEraDay: DateKey | undefined;

export function calendar() {
	const store = (connection ??= openCalendar());
	const { date } = currentEraDay();
	if (lastEraDay !== date) {
		store.markActiveEraDays(date);
		lastEraDay = date;
	}
	return store;
}
