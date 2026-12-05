<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { slide } from 'svelte/transition';
	import { getAppState } from '../app-state.svelte';
	import { asDate, shortDateFormat, type DateKey } from '../calendar';
	import { eraGantt } from '../era-gantt';
	import { eraPalette } from '../eras';
	import type { TimelineLayout } from '../timeline-grid';

	let {
		layout,
		today,
		visibleLeft,
		visibleRight,
		animateRows
	}: {
		layout: TimelineLayout;
		today: DateKey;
		visibleLeft: number;
		visibleRight: number;
		animateRows: boolean;
	} = $props();
	const app = getAppState();
	const rows = $derived(eraGantt(app.data.eras, app.eraSummaries, today, layout));
	const visibleRows = $derived(
		visibleLeft < visibleRight
			? rows.filter(({ bar }) => bar.left < visibleRight && bar.left + bar.width > visibleLeft)
			: []
	);
	const focusedBar = $derived(visibleRows.find(({ era }) => era.id === app.data.focusedEraId)?.bar);
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const duration = $derived(animateRows && motion.current ? 180 : 0);

	function dates(first: DateKey, last: DateKey) {
		const start = shortDateFormat.format(asDate(first));
		return first === last ? start : `${start} – ${shortDateFormat.format(asDate(last))}`;
	}
</script>

{#if visibleRows.length}
	<div class="timeline-axis gantt-gutter" aria-hidden="true"></div>
	<section class="era-gantt" aria-label="Era Gantt chart" transition:slide={{ duration }}>
		<div class="gantt-plot" aria-hidden="true">
			{#if focusedBar}
				<span
					class="gantt-focus"
					style:left={focusedBar.left + 'px'}
					style:width={focusedBar.width + 'px'}
				></span>
			{/if}
		</div>
		<div role="list" aria-label="Era timelines">
			{#each visibleRows as { era, active, first, last, bar } (era.id)}
				{@const focused = era.id === app.data.focusedEraId}
				{@const description = `${era.name} · ${active ? 'Active · ' : ''}${focused ? 'In focus · ' : ''}${dates(first, last)}`}
				{@const palette = eraPalette(era)}
				<div
					class="gantt-row"
					class:active
					class:focused
					role="listitem"
					aria-label={description}
					transition:slide={{ duration }}
				>
					<span class="gantt-timeline" style:left={bar.left + 'px'} title={description}>
						<span
							class="gantt-bar"
							style:--gantt-fill={palette.medium}
							style:--gantt-edge={palette.bright}
							style:width={bar.width + 'px'}
						></span>
						<span class="gantt-label">{era.name}</span>
					</span>
				</div>
			{/each}
		</div>
	</section>
{/if}

<style>
	.gantt-gutter,
	.era-gantt {
		margin-block-start: 6px;
	}
	.gantt-gutter {
		grid-row: 3;
	}
	.era-gantt {
		grid-area: 3 / 2 / 4 / 3;
		position: relative;
		min-width: 0;
		padding-block: 3px 2px;
		border-block: 1px solid var(--line);
	}
	.gantt-plot {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			to right,
			transparent 0 calc(var(--cell) + var(--gap) - 1px),
			color-mix(in srgb, var(--ink) 7%, transparent) calc(var(--cell) + var(--gap) - 1px)
				calc(var(--cell) + var(--gap))
		);
		pointer-events: none;
	}
	.gantt-focus {
		position: absolute;
		inset-block: 0;
		border-block-start: 2px solid color-mix(in srgb, var(--accent) 45%, transparent);
		background: color-mix(in srgb, var(--accent) 11%, transparent);
	}
	.gantt-row {
		position: relative;
		height: 20px;
	}
	.gantt-timeline {
		position: absolute;
		inset-block: 0;
		display: flex;
		align-items: center;
		gap: 5px;
		width: max-content;
	}
	.gantt-label {
		white-space: nowrap;
		font-size: 11px;
		color: var(--muted);
	}
	.active .gantt-label,
	.focused .gantt-label {
		color: var(--ink);
		font-weight: 600;
	}
	.gantt-bar {
		flex: none;
		height: 12px;
		border: 1px solid color-mix(in srgb, var(--gantt-edge) 55%, var(--gantt-fill));
		border-radius: 3px;
		background: var(--gantt-fill);
	}
	.active .gantt-bar {
		border-inline-end: 2px solid var(--gantt-edge);
	}
</style>
