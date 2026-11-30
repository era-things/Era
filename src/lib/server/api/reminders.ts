import * as v from 'valibot';
import { upsertById } from '../../records';
import { reminderSchema, type Reminder } from '../../reminders';
import { resourceIdSchema, trimmedInputString } from '../../validation';
import {
	findOr404,
	invalid,
	noContent,
	parseBody,
	reply,
	resourceId,
	type ApiContext,
	type ApiRoute
} from './shared';

const putReminderSchema = v.strictObject({
	id: v.optional(resourceIdSchema),
	text: trimmedInputString(1, 500, 'Use reminder text of 1–500 characters.'),
	period: reminderSchema.entries.period,
	start: reminderSchema.entries.start,
	overrideEmoji: reminderSchema.entries.overrideEmoji,
	leadDays: reminderSchema.entries.leadDays,
	completedDates: reminderSchema.entries.completedDates
});

function listReminders({ store }: ApiContext) {
	return reply({ reminders: store.readGlobals().reminders });
}

function getReminder({ store, params }: ApiContext) {
	return reply(
		findOr404(store.readGlobals().reminders, resourceId(params.id), 'reminder_not_found', 'Unknown reminder.')
	);
}

function putReminder({ store, body, params }: ApiContext) {
	const id = resourceId(params.id);
	const payload = parseBody(putReminderSchema, body);
	if (payload.id !== undefined && payload.id !== id) invalid('ID must match the URL.', 'id');
	const reminder: Reminder = { ...payload, id };
	store.updateGlobals((data) => ({
		...data,
		reminders: upsertById(data.reminders, reminder)
	}));
	return reply(reminder);
}

function deleteReminder({ store, params }: ApiContext) {
	const id = resourceId(params.id);
	store.updateGlobals((data) => ({
		...data,
		reminders: data.reminders.filter((item) => item.id !== id)
	}));
	return noContent();
}

export const reminderRoutes = [
	{ pattern: /^reminders$/, methods: { GET: listReminders } },
	{
		pattern: /^reminders\/(?<id>[^/]+)$/,
		methods: { GET: getReminder, PUT: putReminder, DELETE: deleteReminder }
	}
] satisfies ApiRoute[];
