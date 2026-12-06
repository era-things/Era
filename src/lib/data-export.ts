import type { BackdropColorSettings } from './backdrop-color';
import type { DateKey } from './calendar';
import type { DayIcons } from './day-icons';
import type { DayNotes } from './day-notes';
import type { Era, EraDays } from './eras';
import type { GitHubActivity } from './github-activity';
import type { Backdrop, BackdropDays } from './backdrops';
import type { MeasuresState } from './measures';
import type { NutritionDays } from './nutrition';
import type { Reminder } from './reminders';
import type { ScreenApp } from './screen-apps';
import type { SleepDays } from './sleep';
import type { CounterDays, LayoutState, TimeDays, WidgetValues } from './widgets';

export type CalendarData = {
	timelineColor: string;
	backdropColor: BackdropColorSettings;
	eras: Era[];
	eraDays: EraDays;
	backdrops: Backdrop[];
	backdropDays: BackdropDays;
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
