<script lang="ts">
	import {
		widgetHandler,
		type WidgetInstanceOfKind,
		type WidgetHandlers,
		type WidgetInstance,
		type WidgetValues,
		type WidgetId
	} from '../widgets';
	import type { Snippet } from 'svelte';
	import type { FoodItem, FoodItemChange } from '../nutrition';
	import NutritionPanel from './NutritionPanel.svelte';
	import MarkdownNote from './MarkdownNote.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';
	import CounterWidget from './CounterWidget.svelte';
	import SleepWidget from './SleepWidget.svelte';
	import TimeWidget from './TimeWidget.svelte';
	let {
		widget,
		getNutritionHistory,
		onnutritionchange = () => false,
		readonly = false,
		onchange = () => {}
	}: {
		widget: WidgetInstance;
		getNutritionHistory?: (signal: AbortSignal) => Promise<FoodItem[]>;
		onnutritionchange?: (change: FoodItemChange) => boolean;
		readonly?: boolean;
		onchange?: (value: WidgetValues[WidgetId]) => boolean | void;
	} = $props();
	const renderers = { sleep, nutrition, note, time, counter } satisfies {
		[K in keyof WidgetHandlers<unknown>]: Snippet<[WidgetInstanceOfKind<K>]>;
	};
</script>

{#snippet sleep(item: WidgetInstanceOfKind<'sleep'>)}
	<SleepWidget
		value={item.value}
		skin={item.skin}
		{readonly}
		onchange={(value) => onchange(value)}
	/>
{/snippet}
{#snippet nutrition(item: WidgetInstanceOfKind<'nutrition'>)}
	<NutritionPanel
		items={item.value}
		{getNutritionHistory}
		{readonly}
		onchange={onnutritionchange}
	/>
{/snippet}
{#snippet note(item: WidgetInstanceOfKind<'note'>)}
	{#if readonly}
		<MarkdownPreview value={item.value} />
	{:else}
		<MarkdownNote value={item.value} onchange={(text) => onchange(text)} />
	{/if}
{/snippet}
{#snippet time(item: WidgetInstanceOfKind<'time'>)}
	<TimeWidget
		id={item.id}
		value={item.value}
		screenApps={item.screenApps}
		{readonly}
		onchange={(value) => onchange(value)}
	/>
{/snippet}
{#snippet counter(item: WidgetInstanceOfKind<'counter'>)}
	<CounterWidget
		counter={item.definition}
		skin={item.skin}
		value={item.value}
		{readonly}
		onchange={(value) => onchange(value)}
	/>
{/snippet}

{@render widgetHandler(widget, renderers)(widget)}
