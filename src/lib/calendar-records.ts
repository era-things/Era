import type { CalendarData } from './data-export';
import { normalizeCounters } from './counters';
import { normalizeDayEmojis } from './day-emojis';
import { normalizeDayNotes } from './day-notes';
import { normalizeEraDays, normalizeEras, type Era, type EraDay } from './eras';
import { normalizeGitHubActivity } from './github-activity';
import { normalizeLayout } from './layout';
import { emptyMeasures, normalizeMeasures, type Measure, type MeasureValue } from './measures';
import { normalizeNutrition, type FoodItem } from './nutrition';
import { normalizeReminders, type Reminder } from './reminders';
import { normalizeScreenApps } from './screen-apps';
import { normalizeSleep } from './sleep';
import { normalizeTime } from './time';
import { DEFAULT_TIMELINE_COLOR, isTimelineColor } from './timeline-color';
import { isRecord } from './validation';
import { normalizeAutomatedValues } from './widget-data';
import { WIDGETS, emptyLayout, type WidgetId } from './widgets';

export type Section = keyof CalendarData;
export type Change = { key: string; before: string | null; after: string | null };
type RecordOptions = {
	includeDefaultSettings?: boolean;
	includeDefaultTimelineColor?: boolean;
};
type PutRecord = (value: unknown, ...path: string[]) => void;
type Decoder = (data: CalendarData, day: string, id: string, value: unknown) => void;
type RecordCodec = { daily: boolean; read: Decoder };
type SectionCodec<K extends Section = Section> = {
	empty: () => CalendarData[K];
	normalize: (value: unknown, resolved: Partial<CalendarData>) => CalendarData[K];
	write: (data: CalendarData, put: PutRecord, options: RecordOptions) => void;
	kinds: Record<string, RecordCodec>;
};

type DailyMapSection = 'notes' | 'emojis' | 'sleep' | 'screenApps' | 'githubActivity';
type NestedDailyMapSection = 'time' | 'automated' | 'counters';

function daySection<K extends DailyMapSection>(
	section: K,
	kind: string,
	normalize: (value: unknown) => CalendarData[K]
): SectionCodec<K> {
	return {
		empty: () => ({}) as CalendarData[K],
		normalize,
		write: (data, put) => {
			for (const [day, value] of Object.entries(data[section])) put(value, kind, day);
		},
		kinds: {
			[kind]: {
				daily: true,
				read: (data, day, _id, value) => {
					(data[section] as Record<string, unknown>)[day] = value;
				}
			}
		}
	};
}

function nestedDaySection<K extends NestedDailyMapSection>(
	section: K,
	kind: string,
	normalize: (value: unknown) => CalendarData[K]
): SectionCodec<K> {
	return {
		empty: () => ({}) as CalendarData[K],
		normalize,
		write: (data, put) => {
			for (const [day, values] of Object.entries(data[section]))
				for (const [id, value] of Object.entries(values)) put(value, kind, day, id);
		},
		kinds: {
			[kind]: {
				daily: true,
				read: (data, day, id, value) => {
					((data[section] as Record<string, Record<string, unknown>>)[day] ??= {})[id] = value;
				}
			}
		}
	};
}

const SECTIONS: { [K in Section]: SectionCodec<K> } = {
	timelineColor: {
		empty: () => DEFAULT_TIMELINE_COLOR,
		normalize: (value) => (isTimelineColor(value) ? value : DEFAULT_TIMELINE_COLOR),
		write: (data, put, { includeDefaultTimelineColor = false }) => {
			if (includeDefaultTimelineColor || data.timelineColor !== DEFAULT_TIMELINE_COLOR)
				put(data.timelineColor, 'timeline-color');
		},
		kinds: {
			'timeline-color': {
				daily: false,
				read: (data, _day, _id, value) => {
					data.timelineColor = value as string;
				}
			}
		}
	},
	eras: {
		empty: () => [],
		normalize: normalizeEras,
		write: (data, put) => {
			for (const era of data.eras) put(era, 'era', era.id);
		},
		kinds: {
			era: {
				daily: false,
				read: (data, _day, _id, value) => {
					data.eras.push(value as Era);
				}
			}
		}
	},
	eraDays: {
		empty: () => ({}),
		normalize: (value, resolved) => normalizeEraDays(value, resolved.eras ?? []),
		write: (data, put) => {
			for (const [day, entries] of Object.entries(data.eraDays))
				for (const [id, entry] of Object.entries(entries)) {
					if (entry.marked) put(true, 'era-mark', day, id);
					if (entry.values) put(entry.values, 'era-value', day, id);
				}
		},
		kinds: {
			'era-mark': {
				daily: true,
				read: (data, day, id, value) => {
					((data.eraDays[day] ??= {})[id] ??= {}).marked = value as true;
				}
			},
			'era-value': {
				daily: true,
				read: (data, day, id, value) => {
					((data.eraDays[day] ??= {})[id] ??= {}).values = value as EraDay['values'];
				}
			}
		}
	},
	emojis: daySection('emojis', 'emoji', normalizeDayEmojis),
	notes: daySection('notes', 'note', normalizeDayNotes),
	measures: {
		empty: emptyMeasures,
		normalize: normalizeMeasures,
		write: (data, put) => {
			for (const def of data.measures.definitions) put(def, 'measure', def.id);
			for (const [day, values] of Object.entries(data.measures.days))
				for (const [id, value] of Object.entries(values)) put(value, 'value', day, id);
		},
		kinds: {
			measure: {
				daily: false,
				read: (data, _day, _id, value) => {
					data.measures.definitions.push(value as Measure);
				}
			},
			value: {
				daily: true,
				read: (data, day, id, value) => {
					(data.measures.days[day] ??= {})[id] = value as MeasureValue;
				}
			}
		}
	},
	nutrition: {
		empty: () => ({}),
		normalize: normalizeNutrition,
		write: (data, put) => {
			for (const [day, items] of Object.entries(data.nutrition)) {
				put(true, 'nutrition-day', day);
				for (const item of items) put(item, 'food', day, item.id);
			}
		},
		kinds: {
			'nutrition-day': {
				daily: true,
				read: (data, day, _id, value) => {
					if (value !== true) throw new Error('Invalid nutrition day');
					data.nutrition[day] ??= [];
				}
			},
			food: {
				daily: true,
				read: (data, day, _id, value) => {
					(data.nutrition[day] ??= []).push(value as FoodItem);
				}
			}
		}
	},
	counters: nestedDaySection('counters', 'counter-value', normalizeCounters),
	sleep: daySection('sleep', 'sleep', normalizeSleep),
	time: nestedDaySection('time', 'time-value', normalizeTime),
	screenApps: daySection('screenApps', 'screen-apps', normalizeScreenApps),
	githubActivity: daySection('githubActivity', 'github-activity', normalizeGitHubActivity),
	automated: nestedDaySection('automated', 'automated-value', normalizeAutomatedValues),
	layout: {
		empty: emptyLayout,
		normalize: normalizeLayout,
		write: (data, put, { includeDefaultSettings = false }) => {
			for (const widget of WIDGETS) {
				const settings = data.layout.widgets[widget.id];
				for (const field of ['visibility', 'skin'] as const)
					if (includeDefaultSettings || settings[field] !== widget[field])
						put(settings[field], 'widget', widget.id, field);
			}
		},
		kinds: {
			widget: {
				daily: false,
				read: (data, day, id, value) => {
					Object.assign(data.layout.widgets[day as WidgetId], { [id]: value });
				}
			}
		}
	},
	reminders: {
		empty: () => [],
		normalize: normalizeReminders,
		write: (data, put) => {
			for (const reminder of data.reminders) put(reminder, 'reminder', reminder.id);
		},
		kinds: {
			reminder: {
				daily: false,
				read: (data, _day, _id, value) => {
					data.reminders.push(value as Reminder);
				}
			}
		}
	}
};

const recordKinds = new Map<string, RecordCodec>(
	Object.values(SECTIONS).flatMap((codec) => Object.entries(codec.kinds))
);

export const isDailyRecordKind = (kind: string) => recordKinds.get(kind)?.daily ?? false;

export const emptyCalendar = (): CalendarData =>
	Object.fromEntries(
		Object.entries(SECTIONS).map(([key, codec]) => [key, codec.empty()])
	) as CalendarData;

export function normalizeCalendarData(raw: Record<string, unknown>): CalendarData {
	if (!isRecord(raw)) throw new Error('Invalid calendar data');
	const canonical: Record<string, unknown> = {};
	for (const [key, codec] of Object.entries(SECTIONS))
		canonical[key] = codec.normalize(raw[key], canonical as Partial<CalendarData>);
	return canonical as CalendarData;
}

// Keys identify independently editable records. Missing rows differ from stored JSON null.
export function records(data: CalendarData, options: RecordOptions = {}) {
	const rows = new Map<string, string>();
	const put: PutRecord = (value, ...path) => rows.set(JSON.stringify(path), JSON.stringify(value));
	for (const codec of Object.values(SECTIONS)) codec.write(data, put, options);
	return rows;
}

export function changes(before: CalendarData, after: CalendarData): Change[] {
	const old = records(before),
		next = records(after);
	return [...new Set([...old.keys(), ...next.keys()])]
		.filter((key) => old.get(key) !== next.get(key))
		.map((key) => ({ key, before: old.get(key) ?? null, after: next.get(key) ?? null }));
}

export function decode(rows: { key: string; value: string }[]): CalendarData {
	const data = emptyCalendar();
	for (const row of rows) {
		const [kind, day, id] = JSON.parse(row.key);
		const decoder = recordKinds.get(kind);
		if (!decoder) throw new Error('Unknown record type');
		decoder.read(data, day, id, JSON.parse(row.value));
	}
	return data;
}
