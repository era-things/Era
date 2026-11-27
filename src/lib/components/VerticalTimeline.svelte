<script lang="ts">
	import { yearOf, type CalendarDay, type DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import { timelineYears } from '../timeline-grid';
	import DaySquare from './DaySquare.svelte';

	let {
		days,
		today,
		selected,
		cellSize,
		emojis,
		verticalColumns = $bindable(28),
		onSelect,
		onNavigate,
		onGapClick
	}: {
		days: CalendarDay[];
		today: DateKey;
		selected: DateKey;
		cellSize: number;
		emojis: DayEmojis;
		verticalColumns?: number;
		onSelect: (key: DateKey, extend?: boolean) => void;
		onNavigate: (key: DateKey, offset: number) => void;
		onGapClick: (event: MouseEvent) => void;
	} = $props();

	let verticalGrid = $state<HTMLDivElement>();
	const years = $derived(timelineYears(days));

	$effect(() => {
		cellSize;
		if (!verticalGrid) return;
		const grid = verticalGrid;
		const updateColumns = () => {
			verticalColumns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
		};
		updateColumns();
		const observer = new ResizeObserver(updateColumns);
		observer.observe(grid);
		return () => observer.disconnect();
	});
</script>

<div class="vertical-timeline">
	<div class="vertical-years">
		{#each years as entry (entry.year)}
			<h2
				class:current-year={entry.year === yearOf(today)}
				style:top={'calc(' +
					Math.floor(entry.offset / verticalColumns) +
					' * (var(--cell) + var(--gap)))'}
			>
				{entry.year}
			</h2>
		{/each}
	</div>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Day buttons already handle keyboard selection.) -->
	<div
		class="vertical-days"
		bind:this={verticalGrid}
		role="group"
		aria-label="Days in date order"
		onclick={onGapClick}
	>
		{#each days as day (day.key)}
			<DaySquare
				{day}
				{today}
				{selected}
				emoji={emojis[day.key] ?? ''}
				{onSelect}
				{onNavigate}
				horizontalStep={1}
				verticalStep={verticalColumns}
			/>
		{/each}
	</div>
</div>

<style>
	.vertical-timeline {
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr);
		padding: 12px;
	}
	.vertical-years {
		position: relative;
	}
	.vertical-years h2 {
		position: absolute;
		left: 0;
		margin: 0;
		font-size: 13px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		line-height: var(--cell);
	}
	.vertical-years .current-year {
		color: var(--accent);
		font-weight: 750;
	}
	.vertical-days {
		display: grid;
		grid-template-columns: repeat(auto-fill, var(--cell));
		grid-auto-rows: var(--cell);
		gap: var(--gap);
	}
	@media (max-width: 560px) {
		.vertical-timeline {
			padding-inline: 8px;
		}
	}
</style>
