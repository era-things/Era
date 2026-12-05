import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as v from 'valibot';
import type { CalendarData } from '../data-export';
import { addDays, type DateKey } from '../calendar';
import type { CalendarScope } from '../calendar-view';
import {
	calendarDataSchema,
	dailyRecordKinds,
	decode,
	globalRecordKinds,
	isDailyRecordKind,
	records
} from '../calendar-records';
import { COUNTERS, HOUR_WIDGETS } from '../widgets';
import type { Era, EraDay } from '../eras';
import type { Location } from '../locations';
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
				'CREATE TABLE records (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value))); PRAGMA user_version=5'
			);
		} else if (version === 4) {
			db.query('DELETE FROM records WHERE key=?').run(JSON.stringify(['era-focus']));
			db.exec('PRAGMA user_version=5');
		} else if (version !== 5) throw new Error('Unknown database version');
	}).immediate();

	const list = db.query<{ key: string; value: string }, []>(
		'SELECT key,value FROM records ORDER BY rowid'
	);
	const byPrefix = db.query<{ key: string; value: string }, [string, string]>(
		'SELECT key,value FROM records WHERE key >= ? AND key < ? ORDER BY rowid'
	);
	const byPrefixAndId = db.query<{ key: string; value: string }, [string, string, string]>(
		`SELECT key,value FROM records WHERE key >= ? AND key < ?
		 AND json_extract(key, '$[2]') IN (SELECT value FROM json_each(?)) ORDER BY rowid`
	);
	// Leave off the closing bracket to include both exact keys and nested records.
	const keyPrefix = (...path: string[]) => JSON.stringify(path).slice(0, -1);
	function rowsFor(kind: string, first?: DateKey, last = first, ids?: string) {
		const start = first ? keyPrefix(kind, first) : keyPrefix(kind);
		const end = last ? keyPrefix(kind, last) : keyPrefix(kind);
		return ids === undefined ? byPrefix.all(start, end + '\uffff') : byPrefixAndId.all(start, end + '\uffff', ids);
	}
	const put = db.query(
		'INSERT INTO records(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
	);
	const remove = db.query('DELETE FROM records WHERE key=?');
	const dueEras = db.query<{ key: string; value: string }, [DateKey]>(
		`SELECT key,value FROM records
		 WHERE key LIKE '["era",%' AND json_extract(value, '$.autoMarkedThrough') < ?`
	);
	const dueLocations = db.query<{ key: string; value: string }, [DateKey]>(
		`SELECT key,value FROM records
		 WHERE key LIKE '["location",%' AND json_extract(value, '$.autoMarkedThrough') < ?`
	);
	const markDay = db.query(
		'INSERT INTO records(key,value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING'
	);
	const read = () => decode(list.all());
	const globalRows = () => globalRecordKinds.flatMap((kind) => rowsFor(kind));
	const readGlobals = () => decode(globalRows());
	const dayRows = (date: DateKey) => dailyRecordKinds.flatMap((kind) => rowsFor(kind, date));
	const readDay = (date: DateKey) => decode([...globalRows(), ...dayRows(date)]);
	const eraDayRows = (first?: DateKey, last?: DateKey) => [
		...rowsFor('era-mark', first, last), ...rowsFor('era-value', first, last)
	];
	const locationDayRows = (first?: DateKey, last?: DateKey) => rowsFor('location-day', first, last);
	const timelineAutomatedIds = new Set<string>([
		...HOUR_WIDGETS.map(({ id }) => id),
		...COUNTERS.map(({ id }) => id),
		'nutrition'
	]);
	const timelineAutomatedIdsJson = JSON.stringify([...timelineAutomatedIds]);
	const timelineRecordKinds = [
		'era-mark',
		'era-value',
		'location-day',
		'emoji',
		'sleep',
		'time-value',
		'counter-value',
		'nutrition-day',
		'food',
		'value'
	] as const;
	function readCalendarBase(timeline: CalendarScope['timeline']) {
		const rows = globalRows();
		if (timeline) {
			const [first, last] = timeline;
			for (const kind of timelineRecordKinds) rows.push(...rowsFor(kind, first, last));
			rows.push(...rowsFor('automated-value', first, last, timelineAutomatedIdsJson));
		}
		return decode(rows);
	}
	const readCalendarDays = (days: readonly DateKey[]) => decode(days.flatMap(dayRows));
	const listeners = new Set<() => void>();
	const totalChanges = db.query<{ count: number }, []>('SELECT total_changes() AS count');
	const dataVersion = db.query<{ data_version: number }, []>('PRAGMA data_version');
	const instance = randomUUID();
	const revision = () => `"${instance}-${dataVersion.get()!.data_version}-${totalChanges.get()!.count}"`;
	let changedEras = 0;
	let changedLocations = 0;
	let changedGlobals = 0;
	let changedTimeline = 0;
	const eraRevision = () => `${dataVersion.get()!.data_version}-${changedEras}`;
	const locationRevision = () => `${dataVersion.get()!.data_version}-${changedLocations}`;
	const baseRevision = (timeline: CalendarScope['timeline']) => {
		const prefix = `${instance}-${dataVersion.get()!.data_version}-${changedGlobals}`;
		return timeline ? `"${prefix}-${changedTimeline}-${timeline.join(',')}"` : `"${prefix}"`;
	};
	function recordChanged(key: string) {
		const [kind, , id] = JSON.parse(key) as [string, string?, string?];
		if (!isDailyRecordKind(kind)) changedGlobals++;
		if (kind === 'era' || kind === 'era-mark' || kind === 'era-value') changedEras++;
		if (kind === 'location' || kind === 'location-day') changedLocations++;
		if (
			timelineRecordKinds.some((name) => name === kind) ||
			(kind === 'automated-value' && id && timelineAutomatedIds.has(id))
		)
			changedTimeline++;
	}
	const dayText = db.query<{ key: string; value: string }, [string]>(
		'SELECT key,value FROM records WHERE key IN (SELECT value FROM json_each(?))'
	);
	const history = db.query<
		{ date: DateKey; marked: number | null; encoded: string | null },
		[string, string, string, string, string, string, number]
	>(
		`SELECT date, max(marked) AS marked, max(encoded) AS encoded FROM (
			SELECT json_extract(key, '$[1]') AS date, 1 AS marked, NULL AS encoded FROM records
			WHERE key >= ? AND key < ? AND json_extract(key, '$[2]') = ?
			UNION ALL
			SELECT json_extract(key, '$[1]') AS date, NULL AS marked, value AS encoded FROM records
			WHERE key >= ? AND key < ? AND json_extract(key, '$[2]') = ?
		) GROUP BY date ORDER BY date DESC LIMIT ?`
	);
	function readEraHistory(id: string, before: DateKey | null, limit: number) {
		const end = (kind: string) => (before ? keyPrefix(kind, before) : keyPrefix(kind) + '\uffff');
		return history
			.all(
				keyPrefix('era-mark'),
				end('era-mark'),
				id,
				keyPrefix('era-value'),
				end('era-value'),
				id,
				limit
			)
			.map(({ date, marked, encoded }) => {
				const entry: EraDay = {};
				if (marked) entry.marked = true;
				if (encoded) entry.values = JSON.parse(encoded);
				return { date, entry };
			});
	}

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
	type Mutation = (data: CalendarData) => CalendarData;
	function apply(current: CalendarData, mutate: Mutation) {
		const before = records(current);
		const next = mutate(current);
		validate(next);
		const after = records(next);
		for (const key of before.keys()) {
			if (after.has(key)) continue;
			remove.run(key);
			recordChanged(key);
		}
		for (const [key, value] of after) {
			if (before.get(key) === value) continue;
			put.run(key, value);
			recordChanged(key);
		}
		return next;
	}
	const update = db.transaction((mutate: Mutation) => apply(read(), mutate));
	const updateDay = db.transaction((date: DateKey, mutate: Mutation) => apply(readDay(date), mutate));
	const updateGlobals = db.transaction((mutate: Mutation) => apply(readGlobals(), mutate));
	const updateEraMarks = db.transaction((days: DateKey[], mutate: Mutation) => {
		const rows = rowsFor('era');
		for (const date of new Set(days)) rows.push(...eraDayRows(date, date));
		return apply(decode(rows), mutate);
	});
	const updateLocationDays = db.transaction((days: DateKey[], mutate: Mutation) => {
		const rows = rowsFor('location');
		for (const date of new Set(days)) rows.push(...locationDayRows(date, date));
		return apply(decode(rows), mutate);
	});

	const markActiveEraDays = db.transaction((today: DateKey) => {
		const due = dueEras.all(today);
		for (const { key, value } of due) {
			const era = JSON.parse(value) as Era;
			let date = era.autoMarkedThrough!;
			while (date < today) {
				date = addDays(date, 1);
				markDay.run(JSON.stringify(['era-mark', date, era.id]), 'true');
			}
			put.run(key, JSON.stringify({ ...era, autoMarkedThrough: today }));
		}
		if (due.length) {
			changedEras++;
			changedGlobals++;
			changedTimeline++;
		}
	});

	const markActiveLocationDays = db.transaction((today: DateKey) => {
		const due = dueLocations.all(today);
		for (const { key, value } of due) {
			const location = JSON.parse(value) as Location;
			let date = location.autoMarkedThrough!;
			while (date < today) {
				date = addDays(date, 1);
				markDay.run(JSON.stringify(['location-day', date]), JSON.stringify(location.id));
			}
			const todayRow = locationDayRows(today, today)[0];
			const todayId = todayRow ? (JSON.parse(todayRow.value) as string) : undefined;
			if (todayId === location.id) {
				put.run(key, JSON.stringify({ ...location, autoMarkedThrough: today }));
			} else {
				const next = { ...location };
				delete next.autoMarkedThrough;
				put.run(key, JSON.stringify(next));
			}
		}
		if (due.length) {
			changedLocations++;
			changedGlobals++;
			changedTimeline++;
		}
	});

	return {
		db,
		read,
		readGlobals: db.transaction(readGlobals),
		readDay: db.transaction(readDay),
		readCalendarBase,
		readCalendarDays,
		readEraDays: () => decode(eraDayRows()).eraDays,
		readLocationDays: () => decode(locationDayRows()).locationDays,
		readEraHistory,
		readDayText: (dates: DateKey[]) =>
			decode(
				dayText.all(
					JSON.stringify(
						dates.flatMap((date) => [
							JSON.stringify(['note', date]),
							JSON.stringify(['emoji', date])
						])
					)
				)
			),
		readNutrition: () =>
			decode([
				...rowsFor('food'),
				...rowsFor('automated-value', undefined, undefined, '["nutrition"]')
			]),
		revision,
		baseRevision,
		eraRevision,
		locationRevision,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		update: (mutate: Mutation) => commit(() => update.immediate(mutate)),
		updateDay: (date: DateKey, mutate: Mutation) => commit(() => updateDay.immediate(date, mutate)),
		updateGlobals: (mutate: Mutation) => commit(() => updateGlobals.immediate(mutate)),
		updateEraMarks: (dates: DateKey[], mutate: Mutation) => commit(() => updateEraMarks.immediate(dates, mutate)),
		updateLocationDays: (dates: DateKey[], mutate: Mutation) => commit(() => updateLocationDays.immediate(dates, mutate)),
		markActiveEraDays: (today: DateKey) => commit(() => markActiveEraDays.immediate(today)),
		markActiveLocationDays: (today: DateKey) => commit(() => markActiveLocationDays.immediate(today)),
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
		store.markActiveLocationDays(date);
		lastEraDay = date;
	}
	return store;
}
