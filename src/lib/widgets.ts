import * as v from 'valibot';
import type { DateKey } from './calendar';
import type { CalendarData } from './data-export';
import { durationSchema } from './duration';
import type { PaletteId } from './measures';
import { foodItemsSchema, NUTRIENTS, type FoodItem } from './nutrition';
import { screenAppsSchema, type ScreenApp } from './screen-apps';
import { emptySleep, sleepSchema, type Sleep } from './sleep';
import { nonNegIntSchema, nonNegNumSchema } from './validation';

export type WidgetIconId = 'phone' | 'gym' | 'reading' | 'movie' | 'steam' | 'weight' | 'steps';

type WidgetKindValues = {
	sleep: Sleep;
	nutrition: FoodItem[];
	counter: number | null;
	time: number | null;
	note: string;
};
export type WidgetKind = keyof WidgetKindValues;
export const WIDGET_VISIBILITIES = ['pinned', 'available', 'with-data', 'hidden'] as const;
export type WidgetVisibility = (typeof WIDGET_VISIBILITIES)[number];
const widgetVisibilitySchema = v.picklist(WIDGET_VISIBILITIES, 'Unknown widget visibility.');

export type WidgetDataContext = { automated: boolean; screenApps?: readonly ScreenApp[] };
type TimeTheme = { ink: string; muted: string; accent: string; surface: string };
type AutomatedExtra = {
	section: 'screenApps';
	field: 'apps';
	schema: typeof screenAppsSchema;
	errorMessage: string;
};

const hasPositiveValue = (value: number | null) => value !== null && value > 0;
const initialSleep = emptySleep();

type WidgetContract = {
	[K in WidgetKind]: {
		id: string;
		name: string;
		kind: K;
		placement: 'main' | 'time' | 'footer';
		storage: { section: string; key?: string };
		schema: v.GenericSchema<WidgetKindValues[K]>;
		hasData: (value: WidgetKindValues[K], context: WidgetDataContext) => boolean;
		compact: boolean;
		visibility: WidgetVisibility;
		skin: string;
		skins: readonly { id: string; name: string }[];
		icon?: WidgetIconId;
		unit?: string;
		integer?: boolean;
		initial: Readonly<WidgetKindValues[K]>;
		sample: Readonly<WidgetKindValues[K]>;
	} & (K extends 'sleep'
		? { fields: readonly WidgetField[] }
		: { fields: readonly [WidgetField]; inputMessage: string }) &
		(K extends 'sleep' | 'time' ? { chartPalette: PaletteId } : object) &
		(K extends 'counter' ? { interpolate?: true } : object) &
		(K extends 'time' ? { theme: TimeTheme; automatedExtra?: AutomatedExtra } : object);
}[WidgetKind];

type WidgetField = {
	name: string;
	type: 'integer' | 'number' | 'time' | 'string' | 'array';
	nullable?: boolean;
	min?: number;
	max?: number;
};

const counterBehavior = (integer: boolean) => {
	return {
		integer,
		schema: v.nullable(integer ? nonNegIntSchema : nonNegNumSchema),
		inputMessage: integer
			? 'Use a non-negative whole number, or null.'
			: 'Use a non-negative number, or null.',
		fields: [
			{
				name: 'value',
				type: integer ? 'integer' : 'number',
				nullable: true,
				min: 0,
				max: Number.MAX_SAFE_INTEGER
			}
		] as const
	};
};

const timeValueSchema = v.nullable(durationSchema);

const timeWidget = <K extends Extract<WidgetIconId, 'phone' | 'gym' | 'reading' | 'movie' | 'steam'>>(
	id: K,
	name: string,
	sample: number,
	chartPalette: PaletteId,
	theme: TimeTheme
) => ({
	id,
	name,
	sample,
	chartPalette,
	theme,
	kind: 'time' as const,
	placement: 'time' as const,
	storage: { section: 'time', key: id } as const,
	schema: timeValueSchema,
	inputMessage: 'Use whole minutes from 0 through 1440, or null.',
	hasData: hasPositiveValue,
	icon: id,
	fields: [{ name: 'durationMinutes', type: 'integer', nullable: true, min: 0, max: 1440 }] as const,
	compact: false,
	visibility: 'available' as const,
	skin: 'simple' as const,
	skins: [{ id: 'simple', name: 'Simple' }] as const,
	initial: 0 as number | null
});

export const WIDGETS = [
	{
		id: 'nutrition',
		name: 'Nutrition',
		kind: 'nutrition',
		placement: 'main',
		storage: { section: 'nutrition' },
		schema: foodItemsSchema,
		inputMessage: 'Invalid food item.',
		hasData: (items) =>
			items.some((item) => item.name.trim() !== '' || NUTRIENTS.some(({ key }) => item[key] > 0)),
		fields: [{ name: 'items', type: 'array' }],
		compact: false,
		visibility: 'available',
		skin: 'simple',
		skins: [{ id: 'simple', name: 'Simple' }],
		initial: [] as FoodItem[],
		sample: [
			{ id: 'example', name: 'Example', quantity: 1, kcal: 1850, protein: 110, fat: 65, carbs: 205 }
		]
	},
	{
		id: 'weight',
		name: 'Weight',
		kind: 'counter',
		interpolate: true,
		placement: 'main',
		...counterBehavior(false),
		hasData: (value) => value !== null,
		storage: { section: 'counters', key: 'weight' },
		icon: 'weight',
		compact: true,
		visibility: 'available',
		skin: 'scale',
		skins: [
			{ id: 'simple', name: 'Simple' },
			{ id: 'scale', name: 'Scale' },
			{ id: 'display', name: 'Display' }
		],
		unit: 'kg',
		initial: null,
		sample: 72.5
	},
	{
		id: 'steps',
		name: 'Steps',
		kind: 'counter',
		placement: 'main',
		...counterBehavior(true),
		hasData: hasPositiveValue,
		storage: { section: 'counters', key: 'steps' },
		icon: 'steps',
		compact: true,
		visibility: 'available',
		skin: 'simple',
		skins: [
			{ id: 'simple', name: 'Simple' },
			{ id: 'pedometer', name: 'Pedometer' }
		],
		unit: '',
		initial: 0,
		sample: 8200
	},
	{
		id: 'sleep',
		name: 'Sleep',
		kind: 'sleep',
		chartPalette: 'violet',
		placement: 'time',
		storage: { section: 'sleep' },
		schema: sleepSchema,
		hasData: (value, { automated }) =>
			value.start !== null ||
			value.end !== null ||
			value.metrics !== undefined ||
			(hasPositiveValue(value.duration) && (automated || value.duration !== initialSleep.duration)),
		fields: [
			{ name: 'startTime', type: 'time', nullable: true },
			{ name: 'wakeUpTime', type: 'time', nullable: true },
			{ name: 'durationMinutes', type: 'integer', nullable: true, min: 0, max: 1439 }
		],
		compact: false,
		visibility: 'available',
		skin: 'lunar-seal',
		skins: [
			{ id: 'simple', name: 'Simple' },
			{ id: 'lunar-seal', name: 'Lunar seal' }
		],
		initial: initialSleep,
		sample: { start: 1395, end: 405, duration: 450 } as Sleep
	},
	{
		...timeWidget('phone', 'Phone screen time', 135, 'blue', {
			ink: '#edeaf5',
			muted: '#beb7d2',
			accent: '#b7abd6',
			surface: '#393449'
		}),
		automatedExtra: {
			section: 'screenApps',
			field: 'apps',
			schema: screenAppsSchema,
			errorMessage: 'Expected a list of distinct apps with usage minutes.'
		} satisfies AutomatedExtra,
		hasData: (value: number | null, { screenApps }: WidgetDataContext) =>
			hasPositiveValue(value) || !!screenApps?.length
	},
	timeWidget('gym', 'Gym time', 70, 'rose', {
		ink: '#e5efe9',
		muted: '#b4cabe',
		accent: '#a7c9ad',
		surface: '#334c45'
	}),
	timeWidget('reading', 'Reading time', 45, 'teal', {
		ink: '#3f4c3f',
		muted: '#5f715d',
		accent: '#506c4f',
		surface: '#e5eadc'
	}),
	timeWidget('movie', 'Movie time', 116, 'amber', {
		ink: '#f2e8e9',
		muted: '#d2bfc7',
		accent: '#e0b6c4',
		surface: '#513d49'
	}),
	timeWidget('steam', 'Steam game time', 90, 'green', {
		ink: '#ebf4fa',
		muted: '#a9c8dc',
		accent: '#b0d7ed',
		surface: '#233e52'
	}),
	{
		id: 'note',
		name: 'Note',
		kind: 'note',
		placement: 'footer',
		storage: { section: 'notes' },
		schema: v.string(),
		inputMessage: 'Expected a string.',
		hasData: (value) => value.trim() !== '',
		fields: [{ name: 'text', type: 'string' }],
		compact: false,
		visibility: 'pinned',
		skin: 'simple',
		skins: [{ id: 'simple', name: 'Simple' }],
		initial: '',
		sample: 'A walk after lunch.\n\n- [ ] Pick up groceries'
	}
] as const satisfies readonly WidgetContract[];

export type Widget = (typeof WIDGETS)[number];
export type WidgetId = Widget['id'];
export const WIDGET_VALUE_RECORD_KINDS = {
	counters: 'counter-value',
	sleep: 'sleep',
	time: 'time-value',
	automated: 'automated-value'
} as const;
type WidgetOfKind<K extends WidgetKind> = Extract<Widget, { kind: K }>;
export type TimeWidget = Extract<Widget, { kind: 'time' }>;
export type TimeId = TimeWidget['id'];
export type HourWidget = WidgetOfKind<'sleep' | 'time'>;
export type HourWidgetId = HourWidget['id'];
export const HOUR_WIDGETS = WIDGETS.filter(
	(widget): widget is HourWidget => widget.kind === 'sleep' || widget.kind === 'time'
);
export const TIME_WIDGETS = WIDGETS.filter(
	(widget): widget is TimeWidget => widget.kind === 'time'
);
export type Counter = Extract<Widget, { kind: 'counter' }>;
export type CounterId = Counter['id'];
export type TimeDays = Record<DateKey, Partial<Record<TimeId, number | null>>>;
export type CounterDays = Record<DateKey, Partial<Record<CounterId, number | null>>>;
export type WidgetSkin<K extends WidgetId = WidgetId> = Extract<
	Widget,
	{ id: K }
>['skins'][number]['id'];
export type WidgetSettings<Skin extends WidgetSkin = WidgetSkin> = {
	visibility: WidgetVisibility;
	skin: Skin;
};
export const COUNTERS = WIDGETS.filter((widget): widget is Counter => widget.kind === 'counter');
export type LayoutState = {
	widgets: { [K in WidgetId]: WidgetSettings<WidgetSkin<K>> };
};
export type WidgetValues = {
	[K in WidgetId]: WidgetKindValues[Extract<Widget, { id: K }>['kind']];
};
export type WidgetInstanceFor<I extends WidgetId> = {
	[K in I]: {
		id: K;
		kind: Extract<Widget, { id: K }>['kind'];
		definition: Extract<Widget, { id: K }>;
		skin: WidgetSkin<K>;
		value: WidgetValues[K];
	} & (Extract<Widget, { id: K }>['kind'] extends 'time'
		? { screenApps?: readonly ScreenApp[] }
		: object);
}[I];
export type WidgetInstance = WidgetInstanceFor<WidgetId>;
export type WidgetInstanceOfKind<K extends WidgetKind> = Extract<WidgetInstance, { kind: K }>;
export type WidgetHandlers<R> = {
	[K in WidgetKind]: (widget: WidgetInstanceOfKind<K>) => R;
};

// Indexing a union loses its argument correlation in TypeScript. Keep the one
// dispatch assertion here; every handler is checked against its own kind.
export function widgetHandler<R>(widget: WidgetInstance, handlers: WidgetHandlers<R>) {
	return handlers[widget.kind] as (widget: WidgetInstance) => R;
}

export function widgetSettingsSchema<K extends WidgetId>(widget: Extract<Widget, { id: K }>) {
	return v.strictObject({
		visibility: widgetVisibilitySchema,
		skin: v.picklist(
			widget.skins.map(({ id }) => id) as WidgetSkin<K>[],
			'Unknown skin for this widget.'
		)
	});
}

export const layoutSchema = v.strictObject({
	widgets: v.strictObject(
		Object.fromEntries(
			WIDGETS.map((widget) => [widget.id, widgetSettingsSchema(widget)])
		) as unknown as {
			[K in WidgetId]: v.GenericSchema<WidgetSettings<WidgetSkin<K>>>;
		}
	)
});

export type WidgetData = Pick<
	CalendarData,
	| 'nutrition'
	| 'notes'
	| 'counters'
	| 'layout'
	| 'measures'
	| 'sleep'
	| 'time'
	| 'automated'
	| 'screenApps'
>;
export type WidgetStorageData<K extends WidgetId> = Pick<
	WidgetData,
	Extract<Widget, { id: K }>['storage']['section']
>;
export type HourWidgetData = WidgetStorageData<HourWidgetId> & Pick<WidgetData, 'automated'>;

const widgetsById = new Map(WIDGETS.map((widget) => [widget.id, widget]));

export const widgetFor = <K extends WidgetId>(id: K) =>
	widgetsById.get(id)! as Extract<Widget, { id: K }>;

export function automatedExtraFor(id: WidgetId): AutomatedExtra | undefined {
	const widget = widgetFor(id);
	return 'automatedExtra' in widget ? widget.automatedExtra : undefined;
}

export const emptyLayout = (): LayoutState => ({
	widgets: Object.fromEntries(
		WIDGETS.map(({ id, visibility, skin }) => [id, { visibility, skin }])
	) as LayoutState['widgets']
});

export function validWidgetValue<K extends WidgetId>(
	id: K,
	value: unknown
): value is WidgetValues[K] {
	return v.is(widgetFor(id).schema, value);
}

export function validCounterValue(id: CounterId, value: unknown): value is number {
	return value !== null && validWidgetValue(id, value);
}

export function setWidgetSettings<K extends WidgetId>(
	layout: LayoutState,
	id: K,
	patch: Partial<WidgetSettings<WidgetSkin<NoInfer<K>>>>
): LayoutState {
	const next = { ...layout.widgets[id], ...patch };
	return { widgets: { ...layout.widgets, [id]: next } };
}
