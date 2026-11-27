import * as v from 'valibot';
import { asDate, daysBetween, type DateKey } from './calendar';
import { createResourceId } from './resource-id';
import {
	dateKeySchema,
	nonNegIntSchema,
	resourceIdSchema,
	storedTrimmedString
} from './validation';

export const PERIODIC_PERIODS = [
	{ value: 'weekly', label: 'Weekly' },
	{ value: 'monthly', label: 'Monthly' },
	{ value: 'yearly', label: 'Yearly' }
] as const;
export type PeriodicPeriod = (typeof PERIODIC_PERIODS)[number]['value'];
export type ReminderPeriod = 'once' | PeriodicPeriod;

export const reminderLeadDaysSchema = v.union([v.literal('always'), nonNegIntSchema]);
export const reminderPeriodSchema = v.picklist(['once', 'weekly', 'monthly', 'yearly']);

export const reminderSchema = v.strictObject({
	id: resourceIdSchema,
	text: storedTrimmedString(1, 500, 'Use reminder text of 1–500 characters.'),
	period: reminderPeriodSchema,
	start: dateKeySchema,
	overrideEmoji: v.boolean(),
	leadDays: reminderLeadDaysSchema,
	completedDates: v.pipe(
		v.array(dateKeySchema),
		v.check((dates) => new Set(dates).size === dates.length)
	)
});

export const remindersSchema = v.pipe(
	v.array(reminderSchema),
	v.check((items) => new Set(items.map((r) => r.id)).size === items.length)
);

export type Reminder = v.InferOutput<typeof reminderSchema>;

export function createReminder(
	text: string,
	start: DateKey,
	period: ReminderPeriod = 'once'
): Reminder {
	return {
		id: createResourceId(),
		text: text.trim(),
		start,
		period,
		overrideEmoji: false,
		leadDays: 0,
		completedDates: []
	};
}

export const isReminderLeadDays = (value: unknown): value is Reminder['leadDays'] =>
	v.is(reminderLeadDaysSchema, value);

export function reminderOverridesEmoji(reminder: Reminder, day: DateKey, today: DateKey): boolean {
	return (
		reminder.overrideEmoji &&
		!reminder.completedDates.includes(day) &&
		(reminder.leadDays === 'always' || daysBetween(today, day) <= reminder.leadDays) &&
		reminderOccursOn(reminder, day)
	);
}

export function setReminderCompleted(
	reminder: Reminder,
	day: DateKey,
	completed: boolean
): Reminder {
	if (!reminderOccursOn(reminder, day)) return reminder;
	const dates = new Set(reminder.completedDates);
	if (completed) dates.add(day);
	else dates.delete(day);
	return { ...reminder, completedDates: [...dates].sort() };
}

/** Each occurrence uses the original start day, clamped for shorter months. */
export function reminderOccursOn(reminder: Reminder, day: DateKey): boolean {
	if (day < reminder.start) return false;
	if (reminder.period === 'once') return day === reminder.start;
	if (reminder.period === 'weekly') return daysBetween(reminder.start, day) % 7 === 0;
	const start = asDate(reminder.start);
	const date = asDate(day);
	if (reminder.period === 'yearly' && start.getUTCMonth() !== date.getUTCMonth()) return false;
	const monthEnd = new Date(date.getTime());
	monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
	return date.getUTCDate() === Math.min(start.getUTCDate(), monthEnd.getUTCDate());
}
