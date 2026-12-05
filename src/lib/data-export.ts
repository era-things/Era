import type { DateKey } from './calendar';
import type { DayEmojis } from './day-emojis';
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
	eras: Era[];
	focusedEraId: string | null;
	eraDays: EraDays;
	locations: Location[];
	locationDays: LocationDays;
	emojis: DayEmojis;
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
