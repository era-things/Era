import { formatSleepTime, type Sleep } from './sleep';
import { widgetFor, type Widget, type WidgetId, type WidgetValues } from './widgets';

function sleepBody(sleep: Readonly<Sleep>) {
	return {
		startTime: formatSleepTime(sleep.start) || null,
		wakeUpTime: formatSleepTime(sleep.end) || null,
		durationMinutes: sleep.duration,
		...(sleep.metrics ? { metrics: sleep.metrics } : {})
	};
}

type WidgetBodies = {
	[W in Widget as W['id']]: W['kind'] extends 'sleep'
		? ReturnType<typeof sleepBody>
		: { [F in W['fields'][0]['name']]: Readonly<WidgetValues[W['id']]> };
};

export function widgetBody<K extends WidgetId>(
	id: K,
	value: Readonly<WidgetValues[NoInfer<K>]>
): WidgetBodies[K];
export function widgetBody(id: WidgetId, value: Readonly<WidgetValues[WidgetId]>) {
	const widget = widgetFor(id);
	return widget.kind === 'sleep'
		? sleepBody(value as Readonly<Sleep>)
		: { [widget.fields[0].name]: value };
}
