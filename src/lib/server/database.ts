import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as v from 'valibot';
import { DEFAULT_BACKDROP_COLOR } from '../backdrop-color';
import type { CalendarData } from '../data-export';
import { addDays, type DateKey } from '../calendar';
import type { CalendarScope } from '../calendar-view';
import { DAY_ICON_RECORD_KIND } from '../day-icons';
import { eraWidgetSourceFor } from '../era-widget-values';
import { GITHUB_ACTIVITY_RECORD_KIND } from '../github-activity';
import {
	calendarDataSchema,
	dailyRecordKinds,
	decode,
	globalRecordKinds,
	isDailyRecordKind,
	records
} from '../calendar-records';
import { COUNTERS, HOUR_WIDGETS, WIDGET_VALUE_RECORD_KINDS, type CounterId } from '../widgets';
import type { Era, EraDay } from '../eras';
import type { Backdrop } from '../backdrops';
import { currentEraDay } from './era-day';

export function validate(data: unknown): asserts data is CalendarData {
	if (!v.safeParse(calendarDataSchema, data).success) throw new Error('Invalid calendar data');
}

type TimerIntervalReceipt = {
	eraId: string;
	date: DateKey;
	minutes: number;
	totalMinutes: number;
};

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
				'CREATE TABLE records (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value))); PRAGMA user_version=8'
			);
			return;
		}
		if (version < 4 || version > 8) throw new Error('Unknown database version');
		if (version === 4) {
			db.query('DELETE FROM records WHERE key=?').run(JSON.stringify(['era-focus']));
		}
		if (version < 6) {
			const modeKey = JSON.stringify(['backdrop-color-mode']);
			const { changes } = db.query(`
				UPDATE records
				SET key=?, value=json_quote(substr(json_extract(value, '$'), 8))
				WHERE key=? AND json_extract(value, '$') IN ('random-week', 'random-month', 'random-year')
			`).run(JSON.stringify(['backdrop-color-period']), modeKey);
			if (changes) {
				db.query('INSERT INTO records(key,value) VALUES (?,?)').run(modeKey, JSON.stringify('random'));
			}
		}
		if (version < 7) {
			db.query(`DELETE FROM records WHERE key >= ? AND key < ?`).run('["emoji",', '["emoji",\uffff');
			db.query(
				`UPDATE records SET value = json_remove(value, '$.stampStyle')
				 WHERE key >= ? AND key < ? AND json_extract(value, '$.stampStyle') IS NOT NULL`
			).run('["era",', '["era",\uffff');
			const oldKeys = {
				variation: JSON.stringify(['backdrop-color-variation']),
				mode: JSON.stringify(['backdrop-color-mode']),
				period: JSON.stringify(['backdrop-color-period']),
				effect: JSON.stringify(['backdrop-color-effect'])
			} as const;
			const oldRows = db
				.query<{ key: string; value: string }, [string, string, string, string]>(
					'SELECT key, value FROM records WHERE key IN (?, ?, ?, ?)'
				)
				.all(oldKeys.variation, oldKeys.mode, oldKeys.period, oldKeys.effect);
			if (oldRows.length) {
				const merged = { ...DEFAULT_BACKDROP_COLOR };
				const byKey = new Map(oldRows.map(({ key, value }) => [key, JSON.parse(value)]));
				if (byKey.has(oldKeys.variation)) merged.variation = byKey.get(oldKeys.variation);
				if (byKey.has(oldKeys.mode)) merged.mode = byKey.get(oldKeys.mode);
				if (byKey.has(oldKeys.period)) merged.period = byKey.get(oldKeys.period);
				if (byKey.has(oldKeys.effect)) merged.effect = byKey.get(oldKeys.effect);
				const isDefault =
					merged.variation === DEFAULT_BACKDROP_COLOR.variation &&
					merged.mode === DEFAULT_BACKDROP_COLOR.mode &&
					merged.period === DEFAULT_BACKDROP_COLOR.period &&
					merged.effect === DEFAULT_BACKDROP_COLOR.effect;
				if (!isDefault) {
					db.query(
						'INSERT INTO records(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
					).run(JSON.stringify(['backdrop-color']), JSON.stringify(merged));
				}
				db.query('DELETE FROM records WHERE key IN (?, ?, ?, ?)').run(
					oldKeys.variation,
					oldKeys.mode,
					oldKeys.period,
					oldKeys.effect
				);
			}
		}
		if (version < 8) {
			db.query(
				`UPDATE records SET key = json_array('backdrop', json_extract(key, '$[1]'))
				 WHERE key >= ? AND key < ?`
			).run('["location",', '["location",\uffff');
			db.query(
				`UPDATE records SET key = json_array('backdrop-day', json_extract(key, '$[1]'))
				 WHERE key >= ? AND key < ?`
			).run('["location-day",', '["location-day",\uffff');
			db.exec('PRAGMA user_version=8');
		}
	}).immediate();

	db.exec(`CREATE TABLE IF NOT EXISTS timer_intervals (
		id TEXT PRIMARY KEY NOT NULL,
		eraId TEXT NOT NULL,
		date TEXT NOT NULL,
		minutes INTEGER NOT NULL,
		totalMinutes INTEGER NOT NULL
	)`);
	const readTimerInterval = db.query<TimerIntervalReceipt, [string]>(
		'SELECT eraId, date, minutes, totalMinutes FROM timer_intervals WHERE id=?'
	);
	const insertTimerInterval = db.query(
		'INSERT INTO timer_intervals (id, eraId, date, minutes, totalMinutes) VALUES (?, ?, ?, ?, ?)'
	);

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
	const removePrefixAndId = db.query(
		`DELETE FROM records WHERE key >= ? AND key < ? AND json_extract(key, '$[2]') = ?`
	);
	const removePrefixByValue = db.query(
		`DELETE FROM records WHERE key >= ? AND key < ? AND json_extract(value, '$') = ?`
	);
	const dueByKind = (kind: string) =>
		db.query<{ key: string; value: string }, [DateKey]>(
			`SELECT key,value FROM records
			 WHERE key >= ? AND key < ? AND json_extract(value, '$.autoMarkedThrough') < ?`.replace(
				'key >= ? AND key < ?',
				`key >= '${keyPrefix(kind)}' AND key < '${keyPrefix(kind)}\uffff'`
			)
		);
	const dueEras = dueByKind('era');
	const dueBackdrops = dueByKind('backdrop');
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
	const backdropDayRows = (first?: DateKey, last?: DateKey) => rowsFor('backdrop-day', first, last);
	function counterHistoryRows(ids: readonly CounterId[]) {
		const encoded = JSON.stringify(ids);
		return [WIDGET_VALUE_RECORD_KINDS.counters, WIDGET_VALUE_RECORD_KINDS.automated].flatMap(
			(kind) => rowsFor(kind, undefined, undefined, encoded)
		);
	}
	const timelineAutomatedIds = new Set<string>([
		...HOUR_WIDGETS.map(({ id }) => id),
		...COUNTERS.map(({ id }) => id),
		'nutrition'
	]);
	const timelineAutomatedIdsJson = JSON.stringify([...timelineAutomatedIds]);
	const timelineRecordKinds = [
		'era-mark',
		'era-value',
		'backdrop-day',
		DAY_ICON_RECORD_KIND,
		'sleep',
		'time-value',
		'counter-value',
		GITHUB_ACTIVITY_RECORD_KIND,
		'nutrition-day',
		'food',
		'value'
	] as const;
	function readCalendarBase(timeline: CalendarScope['timeline']) {
		const rows = globalRows();
		if (timeline) {
			const eraPrefix = keyPrefix('era');
			const interpolatedCounters = new Set<CounterId>();
			for (const row of rows) {
				if (!row.key.startsWith(eraPrefix)) continue;
				const era = JSON.parse(row.value) as Era;
				const counter = eraWidgetSourceFor(era.linkedValue)?.interpolatedCounter;
				if (counter) interpolatedCounters.add(counter);
			}
			const [first, last] = timeline;
			for (const kind of timelineRecordKinds) rows.push(...rowsFor(kind, first, last));
			rows.push(...rowsFor('automated-value', first, last, timelineAutomatedIdsJson));
			// An estimate at the edge of the timeline may need a measurement outside it.
			if (interpolatedCounters.size) rows.push(...counterHistoryRows([...interpolatedCounters]));
		}
		const data = decode(rows);
		// Timeline sources need the GitHub totals. The day window loads repository details.
		for (const activity of Object.values(data.githubActivity)) delete activity.repositories;
		return data;
	}
	const readCalendarDays = (days: readonly DateKey[]) => decode(days.flatMap(dayRows));
	const listeners = new Set<() => void>();
	const totalChanges = db.query<{ count: number }, []>('SELECT total_changes() AS count');
	const dataVersion = db.query<{ data_version: number }, []>('PRAGMA data_version');
	const instance = randomUUID();
	const revision = () => `"${instance}-${dataVersion.get()!.data_version}-${totalChanges.get()!.count}"`;
	let changedEras = 0;
	let changedBackdrops = 0;
	let changedGlobals = 0;
	let changedTimeline = 0;
	const eraRevision = () => `${dataVersion.get()!.data_version}-${changedEras}`;
	const backdropRevision = () => `${dataVersion.get()!.data_version}-${changedBackdrops}`;
	const baseRevision = (timeline: CalendarScope['timeline']) => {
		const prefix = `${instance}-${dataVersion.get()!.data_version}-${changedGlobals}`;
		return timeline ? `"${prefix}-${changedTimeline}-${timeline.join(',')}"` : `"${prefix}"`;
	};
	function recordChanged(key: string) {
		const [kind, , id] = JSON.parse(key) as [string, string?, string?];
		if (!isDailyRecordKind(kind)) changedGlobals++;
		if (kind === 'era' || kind === 'era-mark' || kind === 'era-value') changedEras++;
		if (kind === 'backdrop' || kind === 'backdrop-day') changedBackdrops++;
		if (
			timelineRecordKinds.some((name) => name === kind) ||
			(kind === 'automated-value' && id && timelineAutomatedIds.has(id))
		)
			changedTimeline++;
	}
	const byKeys = db.query<{ key: string; value: string }, [string]>(
		'SELECT key,value FROM records WHERE key IN (SELECT value FROM json_each(?))'
	);
	const history = db.query<
		{ date: DateKey; marked: number | null; encoded: string | null },
		[string, string, string, string, string, string]
	>(
		`SELECT date, max(marked) AS marked, max(encoded) AS encoded FROM (
			SELECT json_extract(key, '$[1]') AS date, 1 AS marked, NULL AS encoded FROM records
			WHERE key >= ? AND key < ? AND json_extract(key, '$[2]') = ?
			UNION ALL
			SELECT json_extract(key, '$[1]') AS date, NULL AS marked, value AS encoded FROM records
			WHERE key >= ? AND key < ? AND json_extract(key, '$[2]') = ?
		) GROUP BY date ORDER BY date DESC`
	);
	function readEraHistory(id: string) {
		return history
			.all(
				keyPrefix('era-mark'),
				keyPrefix('era-mark') + '\uffff',
				id,
				keyPrefix('era-value'),
				keyPrefix('era-value') + '\uffff',
				id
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
	const updateBackdropDays = db.transaction((days: DateKey[], mutate: Mutation) => {
		const rows = rowsFor('backdrop');
		for (const date of new Set(days)) rows.push(...backdropDayRows(date, date));
		return apply(decode(rows), mutate);
	});

	const deleteEraTx = db.transaction((id: string) => {
		const removedDef = remove.run(JSON.stringify(['era', id])).changes;
		const removedMarks = removePrefixAndId.run(
			keyPrefix('era-mark'),
			keyPrefix('era-mark') + '\uffff',
			id
		).changes;
		const removedValues = removePrefixAndId.run(
			keyPrefix('era-value'),
			keyPrefix('era-value') + '\uffff',
			id
		).changes;
		if (removedDef) changedGlobals++;
		if (removedMarks || removedValues) changedTimeline++;
		if (removedDef || removedMarks || removedValues) changedEras++;
	});

	const deleteBackdropTx = db.transaction((id: string) => {
		const removedDef = remove.run(JSON.stringify(['backdrop', id])).changes;
		const removedDays = removePrefixByValue.run(
			keyPrefix('backdrop-day'),
			keyPrefix('backdrop-day') + '\uffff',
			id
		).changes;
		if (removedDef) changedGlobals++;
		if (removedDays) changedTimeline++;
		if (removedDef || removedDays) changedBackdrops++;
	});

	function markActiveRecords<T extends { id: string; autoMarkedThrough?: DateKey }>(
		due: { key: string; value: string }[],
		today: DateKey,
		markFor: (date: DateKey, record: T) => [string, string],
		stillActive?: (record: T) => boolean
	) {
		for (const { key, value } of due) {
			const record = JSON.parse(value) as T;
			let date = record.autoMarkedThrough!;
			while (date < today) {
				date = addDays(date, 1);
				markDay.run(...markFor(date, record));
			}
			if (!stillActive || stillActive(record)) {
				put.run(key, JSON.stringify({ ...record, autoMarkedThrough: today }));
			} else {
				const next = { ...record };
				delete next.autoMarkedThrough;
				put.run(key, JSON.stringify(next));
			}
		}
		return due.length > 0;
	}

	const markActiveEraDays = db.transaction((today: DateKey) => {
		if (
			markActiveRecords<Era>(dueEras.all(today), today, (date, era) => [
				JSON.stringify(['era-mark', date, era.id]),
				'true'
			])
		) {
			changedEras++;
			changedGlobals++;
			changedTimeline++;
		}
	});

	const markActiveBackdropDays = db.transaction((today: DateKey) => {
		const todayRow = backdropDayRows(today, today)[0];
		const todayOwner = todayRow ? (JSON.parse(todayRow.value) as string) : undefined;
		if (
			markActiveRecords<Backdrop>(
				dueBackdrops.all(today),
				today,
				(date, backdrop) => [JSON.stringify(['backdrop-day', date]), JSON.stringify(backdrop.id)],
				(backdrop) => todayOwner === undefined || todayOwner === backdrop.id
			)
		) {
			changedBackdrops++;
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
		readBackdropDays: () => decode(backdropDayRows()).backdropDays,
		readEraHistory,
		readTimerInterval: (id: string) => readTimerInterval.get(id),
		recordTimerInterval: (id: string, receipt: TimerIntervalReceipt) => {
			insertTimerInterval.run(id, receipt.eraId, receipt.date, receipt.minutes, receipt.totalMinutes);
		},
		readCounterHistory: (id: CounterId) => decode(counterHistoryRows([id])),
		readByKeys: (keys: readonly string[][]) =>
			decode(byKeys.all(JSON.stringify(keys.map((key) => JSON.stringify(key))))),
		readNutrition: () =>
			decode([
				...rowsFor('food'),
				...rowsFor('automated-value', undefined, undefined, '["nutrition"]')
			]),
		revision,
		baseRevision,
		eraRevision,
		backdropRevision,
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
		updateBackdropDays: (dates: DateKey[], mutate: Mutation) => commit(() => updateBackdropDays.immediate(dates, mutate)),
		deleteEra: (id: string) => commit(() => deleteEraTx.immediate(id)),
		deleteBackdrop: (id: string) => commit(() => deleteBackdropTx.immediate(id)),
		markActiveEraDays: (today: DateKey) => commit(() => markActiveEraDays.immediate(today)),
		markActiveBackdropDays: (today: DateKey) => commit(() => markActiveBackdropDays.immediate(today)),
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
		store.markActiveBackdropDays(date);
		lastEraDay = date;
	}
	return store;
}
