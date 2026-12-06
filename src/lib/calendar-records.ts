import * as v from 'valibot';
import {
	DEFAULT_BACKDROP_COLOR_EFFECT,
	DEFAULT_BACKDROP_COLOR_MODE,
	DEFAULT_BACKDROP_COLOR_PERIOD,
	DEFAULT_BACKDROP_COLOR_VARIATION,
	backdropColorEffectSchema,
	backdropColorModeSchema,
	backdropColorPeriodSchema,
	backdropColorVariationSchema
} from './backdrop-color';
import type { CalendarData } from './data-export';
import { dayEmojisSchema } from './day-emojis';
import { DAY_ICON_RECORD_KIND, dayIconsSchema } from './day-icons';
import { dayNotesSchema } from './day-notes';
import { eraDaysSchema, erasSchema, type Era, type EraDay } from './eras';
import { GITHUB_ACTIVITY_RECORD_KIND, gitHubActivityDaysSchema } from './github-activity';
import { locationDaysSchema, locationsSchema, type Location } from './locations';
import { emptyMeasures, measuresStateSchema, type Measure, type MeasureValue } from './measures';
import { nutritionDaysSchema, type FoodItem } from './nutrition';
import { remindersSchema, type Reminder } from './reminders';
import { screenAppsDaysSchema } from './screen-apps';
import { sleepDaysSchema } from './sleep';
import { DEFAULT_TIMELINE_COLOR, timelineColorSchema } from './timeline-color';
import { widgetMapSchema } from './widget-data';
import {
	COUNTERS,
	TIME_WIDGETS,
	WIDGETS,
	WIDGET_VALUE_RECORD_KINDS,
	emptyLayout,
	layoutSchema,
	type WidgetId
} from './widgets';

export type Section = keyof CalendarData;
type RecordOptions = {
	includeDefaults?: true | ReadonlySet<string>;
};
type PutRecord = (value: unknown, ...path: string[]) => void;
type Decoder = (data: CalendarData, day: string, id: string, value: unknown) => void;
type RecordCodec = { daily: boolean; read: Decoder };
type SectionCodec<K extends Section = Section> = {
	empty: () => CalendarData[K];
	schema: v.GenericSchema;
	write: (data: CalendarData, put: PutRecord, options: RecordOptions) => void;
	kinds: Record<string, RecordCodec>;
};

type DailyMapSection = 'notes' | 'emojis' | 'dayIcons' | 'sleep' | 'screenApps' | 'githubActivity';
type NestedDailyMapSection = 'time' | 'automated' | 'counters';

function includeDefault({ includeDefaults }: RecordOptions, section: Section) {
	return includeDefaults === true || includeDefaults?.has(section);
}

function settingSection<
	K extends
		| 'timelineColor'
		| 'backdropColorVariation'
		| 'backdropColorMode'
		| 'backdropColorPeriod'
		| 'backdropColorEffect'
>(
	section: K,
	kind: string,
	initial: CalendarData[K],
	schema: v.GenericSchema<CalendarData[K]>
): SectionCodec<K> {
	return {
		empty: () => initial,
		schema,
		write: (data, put, options) => {
			if (data[section] !== initial || includeDefault(options, section)) put(data[section], kind);
		},
		kinds: {
			[kind]: {
				daily: false,
				read: (data, _day, _id, value) => {
					data[section] = value as CalendarData[K];
				}
			}
		}
	};
}

function daySection<K extends DailyMapSection>(
	section: K,
	kind: string,
	schema: v.GenericSchema
): SectionCodec<K> {
	return {
		empty: () => ({}) as CalendarData[K],
		schema,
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
	schema: v.GenericSchema
): SectionCodec<K> {
	return {
		empty: () => ({}) as CalendarData[K],
		schema,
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
	timelineColor: settingSection(
		'timelineColor', 'timeline-color', DEFAULT_TIMELINE_COLOR, timelineColorSchema
	),
	backdropColorVariation: settingSection(
		'backdropColorVariation',
		'backdrop-color-variation',
		DEFAULT_BACKDROP_COLOR_VARIATION,
		backdropColorVariationSchema
	),
	backdropColorMode: settingSection(
		'backdropColorMode',
		'backdrop-color-mode',
		DEFAULT_BACKDROP_COLOR_MODE,
		backdropColorModeSchema
	),
	backdropColorPeriod: settingSection(
		'backdropColorPeriod',
		'backdrop-color-period',
		DEFAULT_BACKDROP_COLOR_PERIOD,
		backdropColorPeriodSchema
	),
	backdropColorEffect: settingSection(
		'backdropColorEffect',
		'backdrop-color-effect',
		DEFAULT_BACKDROP_COLOR_EFFECT,
		backdropColorEffectSchema
	),
	eras: {
		empty: () => [],
		schema: erasSchema,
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
		schema: eraDaysSchema,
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
	locations: {
		empty: () => [],
		schema: locationsSchema,
		write: (data, put) => {
			for (const location of data.locations) put(location, 'location', location.id);
		},
		kinds: {
			location: {
				daily: false,
				read: (data, _day, _id, value) => {
					data.locations.push(value as Location);
				}
			}
		}
	},
	locationDays: {
		empty: () => ({}),
		schema: locationDaysSchema,
		write: (data, put) => {
			for (const [day, id] of Object.entries(data.locationDays)) put(id, 'location-day', day);
		},
		kinds: {
			'location-day': {
				daily: true,
				read: (data, day, _id, value) => {
					data.locationDays[day] = value as string;
				}
			}
		}
	},
	emojis: daySection('emojis', 'emoji', dayEmojisSchema),
	dayIcons: daySection('dayIcons', DAY_ICON_RECORD_KIND, dayIconsSchema),
	notes: daySection('notes', 'note', dayNotesSchema),
	measures: {
		empty: emptyMeasures,
		schema: measuresStateSchema,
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
		schema: nutritionDaysSchema,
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
	counters: nestedDaySection('counters', WIDGET_VALUE_RECORD_KINDS.counters, widgetMapSchema(COUNTERS)),
	sleep: daySection('sleep', WIDGET_VALUE_RECORD_KINDS.sleep, sleepDaysSchema),
	time: nestedDaySection('time', WIDGET_VALUE_RECORD_KINDS.time, widgetMapSchema(TIME_WIDGETS)),
	screenApps: daySection('screenApps', 'screen-apps', screenAppsDaysSchema),
	githubActivity: daySection('githubActivity', GITHUB_ACTIVITY_RECORD_KIND, gitHubActivityDaysSchema),
	automated: nestedDaySection('automated', WIDGET_VALUE_RECORD_KINDS.automated, widgetMapSchema(WIDGETS)),
	layout: {
		empty: emptyLayout,
		schema: layoutSchema,
		write: (data, put, options) => {
			const includeDefaultSettings = includeDefault(options, 'layout');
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
		schema: remindersSchema,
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

export const calendarDataSchema = v.pipe(
	v.strictObject(
		Object.fromEntries(Object.entries(SECTIONS).map(([k, codec]) => [k, codec.schema])) as {
			[K in Section]: v.GenericSchema<CalendarData[K]>;
		}
	),
	v.check(({ eras, eraDays }) => {
		const eraIds = new Set(eras.map(({ id }) => id));
		return Object.values(eraDays).every((entries) => Object.keys(entries).every((id) => eraIds.has(id)));
	}, 'Unknown era reference in eraDays.'),
	v.check(({ locations, locationDays }) => {
		const locationIds = new Set(locations.map(({ id }) => id));
		return Object.values(locationDays).every((id) => locationIds.has(id));
	}, 'Unknown location reference in locationDays.')
);

const recordKinds = new Map<string, RecordCodec>(
	Object.values(SECTIONS).flatMap((codec) => Object.entries(codec.kinds))
);

export const isDailyRecordKind = (kind: string) => recordKinds.get(kind)?.daily ?? false;

export const dailyRecordKinds = [...recordKinds.keys()].filter(isDailyRecordKind);
export const globalRecordKinds = [...recordKinds.keys()].filter((kind) => !isDailyRecordKind(kind));

export const emptyCalendar = (): CalendarData =>
	Object.fromEntries(
		Object.entries(SECTIONS).map(([key, codec]) => [key, codec.empty()])
	) as CalendarData;

// Keys identify independently editable records. Missing rows differ from stored JSON null.
export function records(data: CalendarData, options: RecordOptions = {}) {
	const rows = new Map<string, string>();
	const put: PutRecord = (value, ...path) => rows.set(JSON.stringify(path), JSON.stringify(value));
	for (const codec of Object.values(SECTIONS)) codec.write(data, put, options);
	return rows;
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
