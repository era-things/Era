<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { slide } from 'svelte/transition';
	import { getAppState } from '../app-state.svelte';
	import { asDate, shortDateFormat, type DateKey } from '../calendar';
	import { eraGantt } from '../era-gantt';
	import { eraPalette } from '../eras';
	import type { TimelineLayout } from '../timeline-grid';
	import TimelineTrack from './TimelineTrack.svelte';

	let {
		row,
		layout,
		today,
		visibleLeft,
		visibleRight,
		animateRows,
		onselect
	}: {
		row: number;
		layout: TimelineLayout;
		today: DateKey;
		visibleLeft: number;
		visibleRight: number;
		animateRows: boolean;
		onselect: (id: string) => void;
	} = $props();
	const app = getAppState();
	function dates(first: DateKey, last: DateKey) {
		const start = shortDateFormat.format(asDate(first));
		return first === last ? start : `${start} – ${shortDateFormat.format(asDate(last))}`;
	}
	const rows = $derived(
		eraGantt(app.data.eras, app.eraSummaries, today, layout).map((item) => ({
			...item,
			description: `${item.era.name} · ${item.active ? 'Active · ' : ''}${dates(item.first, item.last)}`
		}))
	);
	const visibleRows = $derived(
		visibleLeft < visibleRight
			? rows.filter(({ bar }) => bar.left < visibleRight && bar.left + bar.width > visibleLeft)
			: []
	);
	const motion = new MediaQuery('prefers-reduced-motion: no-preference');
	const duration = $derived(animateRows && motion.current ? 180 : 0);
</script>

{#if visibleRows.length}
	<TimelineTrack {row} axisClass="gantt-gutter">
		{#snippet axis()}{/snippet}
		<section class="era-gantt" aria-label="Era Gantt chart" transition:slide={{ duration }}>
			<div role="list" aria-label="Era timelines">
				{#each visibleRows as { era, active, description, bar } (era.id)}
					{@const palette = eraPalette(era)}
					<div
						class="gantt-row"
						class:active
						role="listitem"
						aria-label={description}
						transition:slide={{ duration }}
					>
						<button
							type="button"
							class="gantt-timeline"
							style:left={bar.left + 'px'}
							title={description}
							aria-controls="sidebar-panel-eras"
							onclick={() => onselect(era.id)}
						>
							<span
								class="gantt-bar"
								style:--gantt-fill={palette.medium}
								style:--gantt-edge={palette.bright}
								style:width={bar.width + 'px'}
							></span>
							<span class="gantt-label">{era.name}</span>
						</button>
					</div>
				{/each}
			</div>
		</section>
	</TimelineTrack>
{/if}

<style>
	.era-gantt {
		min-width: 0;
		padding-block: 3px 2px;
		border-block: 1px solid var(--line);
		background: repeating-linear-gradient(
			to right,
			transparent 0 calc(var(--cell) + var(--gap) - 1px),
			color-mix(in srgb, var(--ink) 7%, transparent) calc(var(--cell) + var(--gap) - 1px)
				calc(var(--cell) + var(--gap))
		);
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
	.gantt-timeline:hover .gantt-label {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.active .gantt-label {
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
