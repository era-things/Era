// Compile-time contracts: svelte-check must reject mismatched kinds and values.
import { widgetBody } from '../src/lib/api-values';
import { parseWidget } from '../src/lib/server/api/widget-values';
import type { WidgetHandlers, WidgetInstanceOfKind } from '../src/lib/widgets';

function widgetTypeContracts() {
	widgetBody('note', 'A note').text.toUpperCase();
	parseWidget('note', {}).toUpperCase();
	const sleep = parseWidget('sleep', {});
	widgetBody('sleep', sleep).startTime?.toUpperCase();
	// @ts-expect-error Sleep accepts a sleep record, never a counter value.
	widgetBody('sleep', 60);
	// @ts-expect-error Note accepts text, never a duration.
	widgetBody('note', 60);
	// @ts-expect-error Counters use the value field.
	widgetBody('steps', 60).durationMinutes;
	// @ts-expect-error A note parser returns text.
	const parsed: number = parseWidget('note', {});
	// @ts-expect-error Render handlers cannot accept another kind's instance.
	const renderer: WidgetHandlers<void>['sleep'] = (_widget: WidgetInstanceOfKind<'counter'>) => {};
	return { parsed, renderer };
}
void widgetTypeContracts;
