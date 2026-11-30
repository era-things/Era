import * as v from 'valibot';
import { WIDGETS, setWidgetSettings, widgetFor, widgetSettingsSchema } from '../../widgets';
import { apiRouter, parseBody, readJson, reply } from './shared';
import { definition, widgetId } from './widget-values';

export const widgetRoutes = apiRouter()
	.get('/widgets', (c) => {
		const data = c.get('store').readGlobals();
		return reply(c, { widgets: WIDGETS.map((item) => definition(data, item.id)) });
	})
	.get('/widgets/:id', (c) =>
		reply(c, definition(c.get('store').readGlobals(), widgetId(c.req.param('id'))))
	)
	.patch('/widgets/:id', async (c) => {
		const body = await readJson(c);
		const id = widgetId(c.req.param('id'));
		const patch = parseBody(v.partial(widgetSettingsSchema(widgetFor(id))), body);
		const data = c.get('store').updateGlobals((current) => ({
			...current,
			layout: setWidgetSettings(current.layout, id, patch)
		}));
		return reply(c, definition(data, id));
	});
