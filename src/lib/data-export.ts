import type { BackdropColorEffect, BackdropColorMode, BackdropColorPeriod } from './backdrop-color';
import type { DateKey } from './calendar';
import type { DayEmojis } from './day-emojis';
import type { DayIcons } from './day-icons';
import type { DayNotes } from './day-notes';
import type { Era, EraDays } from './eras';
import type { GitHubActivity } from './github-activity';
import type { Location, LocationDays } from './locations';
import type { MeasuresState } from './measures';
import type { NutritionDays } from './nutrition';
import type { Reminder } from './reminders';
import type { ScreenApp } from './screen-apps';
import type { SleepDays } from './sleep';
import type { CounterDays, LayoutState, TimeDays, WidgetValues } from './widgets';

export type CalendarData = {
	timelineColor: string;
	backdropColorVariation: number;
	backdropColorMode: BackdropColorMode;
	backdropColorPeriod: BackdropColorPeriod;
	backdropColorEffect: BackdropColorEffect;
	eras: Era[];
	eraDays: EraDays;
	locations: Location[];
	locationDays: LocationDays;
	emojis: DayEmojis;
	dayIcons: DayIcons;
	measures: MeasuresState;
	reminders: Reminder[];
	nutrition: NutritionDays;
	notes: DayNotes;
	counters: CounterDays;
	sleep: SleepDays;
	time: TimeDays;
	screenApps: Record<DateKey, ScreenApp[]>;
	githubActivity: Record<DateKey, GitHubActivity>;
	automated: Record<DateKey, Partial<WidgetValues>>;
	layout: LayoutState;
};

export type BackupPreview = {
	days: number;
	overwrittenDays: number;
	overwritesOtherData: boolean;
};

export function serializeDataExport(data: CalendarData, now = new Date()): string {
	return JSON.stringify({ app: 'Era', exportedAt: now.toISOString(), ...data }, null, 2);
}
