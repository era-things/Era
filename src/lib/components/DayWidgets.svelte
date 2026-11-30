<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { buildEraDayEntries } from '../era-day-entries';
	import { type EraValueKind, type EraValues } from '../eras';
	import { paletteFor, type MeasureValue } from '../measures';
	import { nutritionTotals, type FoodItem } from '../nutrition';
	import { highlightRemote, pop, reflow } from '../widget-motion';
	import { WIDGETS, type WidgetData, type WidgetId } from '../widgets';
	import { canAttachWidget, dayWidget, isVisible } from '../widget-data';
	import BuiltInWidget from './BuiltInWidget.svelte';
	import DayMeasures, { type DayMeasure } from './DayMeasures.svelte';
	import GitHubActivityWidget from './GitHubActivityWidget.svelte';
	import TimeWidget from './TimeWidget.svelte';
	import WidgetChooser from './WidgetChooser.svelte';

	let {
		day,
		remoteRevision = 0
	}: {
		day: DateKey;
		remoteRevision?: number;
	} = $props();

	const app = getAppState();
	const data = $derived(app.data);
	const eras = $derived(data.eras);
	const eraEntries = $derived(data.eraDays[day]);
	const layout = $derived(data.layout);
	const nutrition = $derived(data.nutrition[day]);
	const notes = $derived(data.notes[day]);
	const counters = $derived(data.counters[day]);
	const measures = $derived(data.measures);
	const sleep = $derived(data.sleep[day]);
	const time = $derived(data.time[day]);
	const automated = $derived(data.automated[day]);
	const screenApps = $derived(data.screenApps[day]);
	const dayRecord = <T,>(value: T | undefined): Record<DateKey, T> =>
		value === undefined ? {} : { [day]: value };
	const widgets: WidgetData = {
		get layout() {
			return layout;
		},
		get measures() {
			return measures;
		},
		get nutrition() {
			return dayRecord(nutrition);
		},
		get notes() {
			return dayRecord(notes);
		},
		get counters() {
			return dayRecord(counters);
		},
		get sleep() {
			return dayRecord(sleep);
		},
		get time() {
			return dayRecord(time);
		},
		get automated() {
			return dayRecord(automated);
		},
		get screenApps() {
			return dayRecord(screenApps);
		}
	};
	const onEraValue = <K extends EraValueKind>(id: string, kind: K, value: EraValues[K] | null) =>
		app.setEraValue(day, id, kind, value);

	let draftTimers = $state<string[]>([]);
	let draftNumbers = $state<string[]>([]);

	const eraDay = $derived(
		buildEraDayEntries({
			eras,
			eraEntries: eraEntries ?? {},
			draftTimers,
			draftNumbers,
			onEraValue,
			onAddTimerDraft: (id) => (draftTimers = [...draftTimers, id]),
			onAddNumberDraft: (id) => (draftNumbers = [...draftNumbers, id]),
			onClearNumberDraft: (id) => (draftNumbers = draftNumbers.filter((draft) => draft !== id))
		})
	);

	function changeEraTime(id: string, minutes: number | null) {
		const accepted = onEraValue(id, 'hours', minutes);
		if (accepted && draftTimers.includes(id))
			draftTimers = draftTimers.filter((item) => item !== id);
		return accepted;
	}

	function focusDraft(node: HTMLElement, draft: boolean) {
		if (draft) node.querySelector('input')?.focus();
	}

	const visible = $derived(WIDGETS.filter(({ id }) => isVisible(widgets, day, id)));
	const timeWidgets = $derived(visible.filter(({ placement }) => placement === 'time'));
	const mainWidgets = $derived(visible.filter(({ placement }) => placement === 'main'));
	const footerWidgets = $derived(visible.filter(({ placement }) => placement === 'footer'));
	const gitHubActivity = $derived(data.githubActivity[day]);

	function highlightValue(id: WidgetId) {
		const widget = dayWidget(widgets, day, id);
		switch (widget.kind) {
			case 'sleep':
				return JSON.stringify(widget.value);
			case 'nutrition':
				return JSON.stringify(nutritionTotals(widget.value));
			case 'time':
			case 'counter':
				return widget.value;
			default:
				return undefined;
		}
	}

	async function getNutritionHistory(signal: AbortSignal): Promise<FoodItem[]> {
		const response = await fetch('/api/nutrition-history?before=' + day, { signal });
		if (!response.ok) throw new Error('Could not load previous items.');
		return response.json();
	}

	const measureValues = $derived(measures.days[day]);
	const definitions = $derived(measures.definitions);
	const attached = $derived<DayMeasure[]>(
		definitions
			.filter(({ id }) => measureValues && Object.hasOwn(measureValues, id))
			.map((measure) => ({
				...measure,
				id: 'measure-' + measure.id,
				value: measureValues![measure.id],
				onchange: (value) => changeMeasure(measure.id, value),
				onremove: () => changeMeasure(measure.id)
			}))
	);

	function changeMeasure(id: string, value?: MeasureValue) {
		app.setDayMeasure(day, id, value);
	}

	const choices = $derived([
		...WIDGETS.filter(({ id }) => canAttachWidget(widgets, day, id)).map(({ id, name }) => ({
			id: 'widget-' + id,
			name,
			color: '',
			add: () => app.attachWidget(day, id)
		})),
		...eraDay.timerChoices,
		...eraDay.measureChoices,
		...definitions
			.filter(({ id }) => !measureValues || !Object.hasOwn(measureValues, id))
			.map((measure) => ({
				...measure,
				id: 'measure-' + measure.id,
				color: paletteFor(measure.palette).bright,
				add: () => changeMeasure(measure.id, measure.type === 'boolean' ? false : 0)
			}))
	]);
</script>

{#snippet widget(id: WidgetId)}
	<BuiltInWidget
		widget={dayWidget(widgets, day, id)}
		{getNutritionHistory}
		onnutritionchange={(change) => app.editNutrition(day, [change])}
		readonly={automated?.[id] !== undefined}
		onchange={(value) => app.setWidgetValue(day, id, value)}
	/>
{/snippet}

<section class="day-widget-stack" aria-label="Day widgets" use:reflow>
	<div class="day-widgets" use:reflow>
		{#each mainWidgets as definition (definition.id)}
			<div
				class:compact-widget={definition.compact}
				class:full-widget={!definition.compact}
				use:highlightRemote={{ revision: remoteRevision, value: highlightValue(definition.id) }}
				transition:pop
			>
				{@render widget(definition.id)}
			</div>
		{/each}
		<div class="time-widget-block" role="group" aria-label="Hours in a day" use:reflow>
			{#each timeWidgets as definition (definition.id)}
				<div
					class="time-widget-row"
					use:highlightRemote={{ revision: remoteRevision, value: highlightValue(definition.id) }}
					transition:pop
				>
					{@render widget(definition.id)}
				</div>
			{/each}
			{#each eraDay.timers as era (era.id)}
				<div
					class="time-widget-row"
					use:focusDraft={draftTimers.includes(era.id)}
					use:highlightRemote={{
						revision: remoteRevision,
						value: eraEntries?.[era.id]?.values?.hours
					}}
				>
					<TimeWidget
						era={{ ...era, remove: () => changeEraTime(era.id, null) }}
						value={eraEntries?.[era.id]?.values?.hours ?? null}
						onchange={(minutes) => changeEraTime(era.id, minutes)}
					/>
				</div>
			{/each}
		</div>
		{#if gitHubActivity}
			<div
				class="full-widget"
				use:highlightRemote={{
					revision: remoteRevision,
					value: `${gitHubActivity.commits}/${gitHubActivity.additions}/${gitHubActivity.deletions}`
				}}
				transition:pop
			>
				<GitHubActivityWidget activity={gitHubActivity} />
			</div>
		{/if}
	</div>
	<DayMeasures measures={[...attached, ...eraDay.measureCards]} {remoteRevision} />
	{#each footerWidgets as definition (definition.id)}
		<div transition:pop>{@render widget(definition.id)}</div>
	{/each}
	<WidgetChooser {choices} onmanage={() => app.showView('layout')} />
</section>

<style>
	.day-widget-stack {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		margin-top: 10px;
	}
	.day-widgets {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 14px;
	}
	:global(.day-eras) + .day-widget-stack .day-widgets {
		margin-top: 0;
	}
	.full-widget,
	.time-widget-block {
		flex: 0 0 100%;
		min-width: 0;
	}
	.compact-widget {
		flex: 1 1 calc((100% - 20px) / 3);
		min-width: min(120px, 100%);
	}
	.time-widget-block {
		overflow: clip;
		border-radius: 4px;
	}
	.day-widgets:not(:has(> :not(.time-widget-block), .time-widget-row)),
	.time-widget-block:not(:has(> .time-widget-row)) {
		display: none;
	}
	.time-widget-row :global(.sleep-widget),
	.time-widget-row :global(.time-widget) {
		border-radius: 0;
	}
</style>
