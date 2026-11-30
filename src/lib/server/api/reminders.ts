import * as v from 'valibot';
import { upsertById } from '../../records';
import { reminderSchema, type Reminder } from '../../reminders';
import { resourceIdSchema, trimmedInputString } from '../../validation';
import {
	apiRouter,
	findOr404,
	invalid,
	noContent,
	parseBody,
	readJson,
	reply,
	resourceId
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

export const reminderRoutes = apiRouter()
	.get('/reminders', (c) => reply(c, { reminders: c.get('store').readGlobals().reminders }))
	.get('/reminders/:id', (c) =>
		reply(
			c,
			findOr404(
				c.get('store').readGlobals().reminders,
				resourceId(c.req.param('id')),
				'reminder_not_found',
				'Unknown reminder.'
			)
		)
	)
	.put('/reminders/:id', async (c) => {
		const payload = parseBody(putReminderSchema, await readJson(c));
		const id = resourceId(c.req.param('id'));
		if (payload.id !== undefined && payload.id !== id) invalid('ID must match the URL.', 'id');
		const reminder: Reminder = { ...payload, id };
		c.get('store').updateGlobals((data) => ({
			...data,
			reminders: upsertById(data.reminders, reminder)
		}));
		return reply(c, reminder);
	})
	.delete('/reminders/:id', (c) => {
		const id = resourceId(c.req.param('id'));
		c.get('store').updateGlobals((data) => ({
			...data,
			reminders: data.reminders.filter((item) => item.id !== id)
		}));
		return noContent(c);
	});
