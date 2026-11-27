import * as v from 'valibot';
import { WIDGETS, setWidgetSettings, widgetFor, widgetSettingsSchema } from '../../widgets';
import { parseBody, reply, type ApiContext, type ApiRoute } from './shared';
import { definition, widgetId } from './widget-values';

function listWidgets({ store }: ApiContext) {
	const data = store.read();
	return reply({ widgets: WIDGETS.map((item) => definition(data, item.id)) });
}

function getWidget({ store, params }: ApiContext) {
	return reply(definition(store.read(), widgetId(params.id)));
}

function updateWidget({ store, body, params }: ApiContext) {
	const id = widgetId(params.id);
	const patch = parseBody(v.partial(widgetSettingsSchema(widgetFor(id))), body);
	const data = store.update((current) => ({
		...current,
		layout: setWidgetSettings(current.layout, id, patch)
	}));
	return reply(definition(data, id));
}

export const widgetRoutes = [
	{ pattern: /^widgets$/, methods: { GET: listWidgets } },
	{ pattern: /^widgets\/(?<id>[^/]+)$/, methods: { GET: getWidget, PATCH: updateWidget } }
] satisfies ApiRoute[];
