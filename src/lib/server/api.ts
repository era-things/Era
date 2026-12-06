import { Hono } from 'hono';
import * as v from 'valibot';
import { backdropColorPatchSchema } from '../backdrop-color';
import { timelineColorSchema } from '../timeline-color';
import { gitHubRepositoryRoutes, phoneAppRoutes } from './api/activity-items';
import { calendarViewRoutes } from './api/calendar-view';
import { dayRoutes } from './api/days';
import { eraRoutes } from './api/eras';
import { revisionEvents } from './api/events';
import { backdropRoutes } from './api/backdrops';
import { measureRoutes } from './api/measures';
import { nutritionItemRoutes } from './api/nutrition-items';
import { reminderRoutes } from './api/reminders';
import {
	ApiError,
	fail,
	parseBody,
	readJson,
	reply,
	type ApiContext,
	type ApiEnv,
	type Store
} from './api/shared';
import { widgetRoutes } from './api/widgets';
import { BackupChanged, InvalidBackup, previewBackup, restoreBackup } from './backup';
import { calendar } from './database';
import { currentEraDay } from './era-day';

const WRITE_METHODS = ['PUT', 'PATCH', 'POST', 'DELETE'];
const API_METHODS = ['GET', ...WRITE_METHODS];

const timelineColorBody = v.strictObject({
	color: v.pipe(
		v.string('Use a six-digit hex color.'),
		v.transform((s) => s.toLowerCase()),
		timelineColorSchema
	)
});

function backupResponse(c: ApiContext, run: () => unknown) {
	try {
		return reply(c, run());
	} catch (error) {
		if (error instanceof InvalidBackup) fail(400, 'invalid_backup', error.message, 'body');
		if (error instanceof BackupChanged)
			return reply(
				c,
				{
					error: { code: 'import_preview_changed', message: error.message },
					preview: error.preview
				},
				409
			);
		throw error;
	}
}

async function importData(c: ApiContext) {
	const body = await readJson(c);
	const preview = c.req.header('x-era-import-preview');
	let expectedPreview: unknown;
	if (preview !== undefined) {
		try {
			expectedPreview = JSON.parse(preview);
		} catch {
			fail(400, 'invalid_preview', 'Use a valid import summary.');
		}
	}
	return backupResponse(c, () => restoreBackup(c.get('store'), body, expectedPreview));
}

export function createApiApp(getStore: () => Store = calendar) {
	const app = new Hono<ApiEnv>().basePath('/api');

	app.use('*', async (c, next) => {
		const origin = c.req.header('origin');
		if (
			WRITE_METHODS.includes(c.req.method) &&
			(c.req.header('sec-fetch-site') === 'cross-site' ||
				(origin !== undefined && origin !== new URL(c.req.url).origin))
		)
			fail(403, 'cross_site_request', 'Cross-site writes are not allowed.');

		c.set('store', getStore());
		await next();
	});

	app
		.get('/events', revisionEvents)
		.get('/today', (c) => reply(c, currentEraDay()))
		.get('/data', (c) => reply(c, c.get('store').read()))
		.put('/settings/timeline-color', async (c) => {
			const { color: timelineColor } = parseBody(
				timelineColorBody,
				await readJson(c),
				'Use a six-digit hex color.',
				'color'
			);
			c.get('store').updateGlobals((data) => ({ ...data, timelineColor }));
			return reply(c, { color: timelineColor });
		})
		.patch('/settings/backdrop-color', async (c) => {
			const patch = parseBody(
				backdropColorPatchSchema,
				await readJson(c),
				'Use valid backdrop color settings.'
			);
			const next = c
				.get('store')
				.updateGlobals((data) => ({ ...data, backdropColor: { ...data.backdropColor, ...patch } }));
			return reply(c, next.backdropColor);
		})
		.post('/data/import', importData)
		.post('/data/import/preview', async (c) => {
			const body = await readJson(c);
			return backupResponse(c, () => previewBackup(c.get('store'), body));
		})
		.route('/', widgetRoutes)
		.route('/', calendarViewRoutes)
		.route('/', nutritionItemRoutes)
		.route('/', phoneAppRoutes)
		.route('/', gitHubRepositoryRoutes)
		.route('/', dayRoutes)
		.route('/', measureRoutes)
		.route('/', reminderRoutes)
		.route('/', eraRoutes)
		.route('/', backdropRoutes);

	app.notFound((c) => {
		const allowed = API_METHODS.filter((method) =>
			app.router.match(method, c.req.path)[0].some(([[, r]]) => r.method === method)
		);
		if (allowed.length) {
			const allow = allowed
				.flatMap((method) => (method === 'GET' ? ['GET', 'HEAD'] : [method]))
				.join(', ');
			return reply(
				c,
				{ error: { code: 'method_not_allowed', message: 'Supported methods: ' + allow + '.' } },
				405,
				{ allow }
			);
		}
		return reply(c, { error: { code: 'not_found', message: 'Unknown API resource.' } }, 404);
	});

	app.onError((error, c) => {
		if (error instanceof ApiError)
			return reply(
				c,
				{
					error: {
						code: error.code,
						message: error.message,
						...(error.field ? { field: error.field } : {})
					}
				},
				error.status
			);
		console.error('API request failed', error);
		return reply(
			c,
			{ error: { code: 'internal_error', message: 'Could not complete this request.' } },
			500
		);
	});

	return app;
}

export const apiApp = createApiApp();
