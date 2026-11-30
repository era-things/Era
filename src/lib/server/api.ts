import * as v from 'valibot';
import { timelineColorSchema } from '../timeline-color';
import { activityItemRoutes } from './api/activity-items';
import { calendarViewRoutes } from './api/calendar-view';
import { dayRoutes } from './api/days';
import { eraRoutes } from './api/eras';
import { measureRoutes } from './api/measures';
import { nutritionItemRoutes } from './api/nutrition-items';
import { reminderRoutes } from './api/reminders';
import {
	ApiError,
	fail,
	parseBody,
	reply,
	type ApiContext,
	type ApiMethod,
	type ApiRoute,
	type Store
} from './api/shared';
import { widgetRoutes } from './api/widgets';
import { BackupChanged, InvalidBackup, previewBackup, restoreBackup } from './backup';
import { calendar } from './database';
import { currentEraDay } from './era-day';

const timelineColorBody = v.strictObject({
	color: v.pipe(
		v.string('Use a six-digit hex color.'),
		v.transform((s) => s.toLowerCase()),
		timelineColorSchema
	)
});

function setTimelineColor({ store, body }: ApiContext) {
	const { color: timelineColor } = parseBody(
		timelineColorBody,
		body,
		'Use a six-digit hex color.',
		'color'
	);
	store.updateGlobals((data) => ({ ...data, timelineColor }));
	return reply({ color: timelineColor });
}

function backupResponse(run: () => unknown) {
	try {
		return reply(run());
	} catch (error) {
		if (error instanceof InvalidBackup) fail(400, 'invalid_backup', error.message, 'body');
		if (error instanceof BackupChanged)
			return reply(
				{
					error: { code: 'import_preview_changed', message: error.message },
					preview: error.preview
				},
				409
			);
		throw error;
	}
}

function importData({ store, body, headers }: ApiContext) {
	const preview = headers.get('x-era-import-preview');
	let expectedPreview: unknown;
	if (preview !== null) {
		try {
			expectedPreview = JSON.parse(preview);
		} catch {
			fail(400, 'invalid_preview', 'Use a valid import summary.');
		}
	}
	return backupResponse(() => restoreBackup(store, body, expectedPreview));
}

const routes: ApiRoute[] = [
	{ pattern: /^today$/, methods: { GET: () => reply(currentEraDay()) } },
	{ pattern: /^data$/, methods: { GET: ({ store }) => reply(store.read()) } },
	{ pattern: /^settings\/timeline-color$/, methods: { PUT: setTimelineColor } },
	{ pattern: /^data\/import$/, methods: { POST: importData } },
	{
		pattern: /^data\/import\/preview$/,
		methods: { POST: ({ store, body }) => backupResponse(() => previewBackup(store, body)) }
	},
	...widgetRoutes,
	...calendarViewRoutes,
	...dayRoutes,
	...nutritionItemRoutes,
	...activityItemRoutes,
	...measureRoutes,
	...reminderRoutes,
	...eraRoutes
];

export async function handleApi(
	request: Request,
	path: string,
	store: Store = calendar()
): Promise<Response> {
	try {
		const method = request.method === 'HEAD' ? 'GET' : request.method;
		const origin = request.headers.get('origin');
		if (
			method !== 'GET' &&
			(request.headers.get('sec-fetch-site') === 'cross-site' ||
				(origin !== null && origin !== new URL(request.url).origin))
		)
			fail(403, 'cross_site_request', 'Cross-site writes are not allowed.');
		let matched: { route: (typeof routes)[number]; match: RegExpExecArray } | undefined;
		for (const route of routes) {
			const match = route.pattern.exec(path);
			if (match) {
				matched = { route, match };
				break;
			}
		}
		if (!matched) fail(404, 'not_found', 'Unknown API resource.');
		if (!Object.hasOwn(matched.route.methods, method)) {
			const allowed = Object.keys(matched.route.methods).join(', ');
			return reply(
				{ error: { code: 'method_not_allowed', message: 'Supported methods: ' + allowed + '.' } },
				405,
				{ allow: allowed }
			);
		}
		let body: unknown;
		if (['PUT', 'PATCH', 'POST'].includes(method)) {
			if (
				request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
				'application/json'
			)
				fail(415, 'unsupported_media_type', 'Use Content-Type: application/json.');
			try {
				body = await request.json();
			} catch {
				fail(400, 'invalid_json', 'Request body is not valid JSON.', 'body');
			}
		}
		const handler = matched.route.methods[method as ApiMethod]!;
		return await handler({
			store,
			headers: request.headers,
			url: new URL(request.url),
			body,
			params: matched.match.groups ?? {},
			method
		});
	} catch (error) {
		if (error instanceof ApiError)
			return reply(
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
			{ error: { code: 'internal_error', message: 'Could not complete this request.' } },
			500
		);
	}
}
