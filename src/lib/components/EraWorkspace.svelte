<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import type { Snippet } from 'svelte';
	import { getAppState } from '../app-state.svelte';
	import { asDate, formatDate, shortDateFormat, type DateKey } from '../calendar';
	import type { Era } from '../eras';
	import { backdropPalette } from '../backdrops';
	import { createRangePicker } from '../range-picker.svelte';
	import type { TimelinePeriod } from '../timeline-period';
	import EraRangeTools from './EraRangeTools.svelte';
	import EraSidebar, { type SidebarTab } from './EraSidebar.svelte';

	let {
		horizontal,
		period,
		onperiodchange,
		reminderMarked,
		hoveredDay,
		previewDay,
		selectedDay,
		eraId,
		routeEra,
		sidebarTab = $bindable<SidebarTab>('day'),
		onSelectDay,
		onSelectHistoryDay,
		timelineScrollbar,
		timeline,
		dayEditor
	}: {
		horizontal: boolean;
		period: TimelinePeriod;
		onperiodchange: (period: TimelinePeriod) => void;
		reminderMarked: boolean;
		hoveredDay?: DateKey;
		previewDay: DateKey;
		selectedDay: DateKey;
		eraId: string | null;
		routeEra: Era | undefined;
		sidebarTab?: SidebarTab;
		onSelectDay: (day: DateKey, openDay?: boolean) => void;
		onSelectHistoryDay?: (day: DateKey) => void;
		timelineScrollbar: Snippet;
		timeline: Snippet<
			[
				markRange: readonly [DateKey, DateKey] | undefined,
				onSelect: (day: DateKey, extend?: boolean) => void,
				onSelectEra: (id: string) => void
			]
		>;
		dayEditor: Snippet;
	} = $props();

	const app = getAppState();
	const backdrops = $derived(app.data.backdrops);
	const previewBackdrop = $derived.by(() => {
		const id = app.data.backdropDays[previewDay];
		return id ? backdrops.find((item) => item.id === id) : undefined;
	});

	const picker = createRangePicker(app, {
		getPreferredEra: () => routeEra,
		getHoveredDay: () => hoveredDay
	});

	let eraTimelineWidth = $state(0);
	let sidebarWidth = $state<number>();
	let sidebar = $state<EraSidebar>();

	export function cancelMarkRange() {
		picker.cancel();
	}

	export function scrollDayToTop() {
		sidebar?.scrollDayToTop();
	}

	export function scrollDayHeaderIntoView() {
		sidebar?.scrollDayHeaderIntoView();
	}

	function pickGridDay(day: DateKey, extend = false) {
		if (picker.pickDay(day, extend)) return;
		onSelectDay(day);
	}
</script>

<div
	style:--era-sidebar-width={sidebarWidth !== undefined ? sidebarWidth + 'px' : undefined}
	class={['view-workspace', horizontal ? 'with-era-workspace' : 'with-day-panel']}
>
	<div class="era-timeline" bind:clientWidth={eraTimelineWidth}>
		{#if horizontal}
			{@render timelineScrollbar()}
		{/if}
		<div class="timeline-toolbar">
			{#if picker.hasTargets}
				<button
					class="era-btn-sm era-mark-range"
					type="button"
					aria-label="Mark range"
					aria-expanded={picker.picking}
					onclick={() => (picker.picking ? picker.cancel() : picker.start())}
					title="Mark range (or Shift-click two days)"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M16 19h6" />
						<path d="M16 2v4" />
						<path d="M19 16v6" />
						<path d="M21 12.598V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5" />
						<path d="M3 10h18" />
						<path d="M8 2v4" />
					</svg>
				</button>
			{/if}
			{#if horizontal}
				<div class="period-control" role="group" aria-label="Timeline view">
					<button
						type="button"
						aria-pressed={period === 'week'}
						onclick={() => onperiodchange('week')}>Week</button
					>
					<button
						type="button"
						aria-pressed={period === 'day'}
						onclick={() => onperiodchange('day')}>Day</button
					>
				</div>
			{/if}
			<div class="day-preview" role="group" aria-label="Day preview">
				{#if reminderMarked}
					<CircleAlert size={13} color="var(--danger)" aria-label="Reminder" />
				{/if}
				{#if previewBackdrop}
					<span
						class="preview-backdrop-swatch"
						style:border-color={backdropPalette(previewBackdrop).bright}
						aria-hidden="true"
					></span>
					<span class="preview-backdrop-name era-truncate" title={previewBackdrop.name}
						>{previewBackdrop.name}</span
					>
				{/if}
				<time datetime={previewDay} title={formatDate(previewDay)}>
					{shortDateFormat.format(asDate(previewDay))}
				</time>
			</div>
		</div>
		<EraRangeTools {picker} />
		{@render timeline(picker.markRange, pickGridDay, (id) => void sidebar?.openEra(id))}
	</div>
	<EraSidebar
		bind:this={sidebar}
		bind:sidebarTab
		bind:sidebarWidth
		timelineWidth={eraTimelineWidth}
		resizable={horizontal}
		{selectedDay}
		{eraId}
		unavailable={eraId !== null && !routeEra}
		{onSelectHistoryDay}
		onPickEraRange={(id) => picker.startForEra(id)}
		onPickBackdropRange={(id) => picker.startForBackdrop(id)}
		{dayEditor}
	/>
</div>

<style>
	.view-workspace.with-era-workspace {
		--era-grid-margin: clamp(8px, 1vw, 12px);
		grid-template-columns: minmax(0, 1fr) clamp(
				280px,
				var(--era-sidebar-width, 30vw),
				min(620px, 55vw)
			);
		grid-template-rows: minmax(0, 1fr);
		overflow-y: auto;
	}
	.with-day-panel .era-timeline {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	.timeline-toolbar {
		display: flex;
		align-items: center;
		gap: 8px;
		position: relative;
		z-index: 5;
		margin: 8px var(--era-grid-margin, 12px) 3px;
	}
	.era-mark-range {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		padding: 0;
	}
	.era-mark-range:hover,
	.era-mark-range[aria-expanded='true'] {
		background: var(--hover);
		color: var(--accent);
	}
	.period-control {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--line);
		border-radius: 4px;
	}
	.period-control button {
		height: 22px;
		padding-inline: 7px;
		border-radius: 2px;
		font-size: 11px;
		color: var(--muted);
	}
	.period-control button:hover,
	.period-control button[aria-pressed='true'] {
		background: var(--hover);
		color: var(--ink);
	}
	.period-control button[aria-pressed='true'] {
		font-weight: 650;
	}
	.day-preview {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		max-width: 45%;
		margin-inline-start: auto;
		min-height: 28px;
		font-size: 12px;
		white-space: nowrap;
	}
	.preview-backdrop-swatch {
		flex: none;
		width: 9px;
		height: 9px;
		border: 1.5px solid;
		border-radius: 3px;
	}
	.preview-backdrop-name {
		color: var(--muted);
	}
	.with-era-workspace .era-timeline {
		display: grid;
		align-self: start;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	@media (max-width: 640px) {
		.timeline-toolbar {
			gap: 4px;
		}
		.view-workspace.with-era-workspace {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: max-content auto;
		}
	}
</style>
