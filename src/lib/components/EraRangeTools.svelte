<script lang="ts">
	import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
	import type { Snippet } from 'svelte';
	import { getAppState } from '../app-state.svelte';
	import { daysBetween, formatDate, type DateKey } from '../calendar';
	import { datesToMark, type Era } from '../eras';

	let {
		visibleEras,
		hoveredDay,
		toolbar
	}: {
		visibleEras: Era[];
		hoveredDay?: DateKey;
		toolbar: Snippet<[markButton?: Snippet]>;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const eraDays = $derived(app.data.eraDays);

	let rangePicking = $state(false);
	let rangeAnchor = $state<DateKey>();
	let rangeEnd = $state<DateKey>();
	let rangeEraId = $state('');
	let recentMark = $state<{ id: string; dates: DateKey[]; marked: boolean }>();

	const markableEras = $derived(eras.filter((era) => !era.archived));
	const previewEnd = $derived(rangeEnd ?? hoveredDay);
	const markRange = $derived<readonly [DateKey, DateKey] | undefined>(
		rangeAnchor && previewEnd
			? rangeAnchor <= previewEnd
				? [rangeAnchor, previewEnd]
				: [previewEnd, rangeAnchor]
			: rangeAnchor
				? [rangeAnchor, rangeAnchor]
				: undefined
	);
	const rangeDayCount = $derived(
		markRange && previewEnd ? daysBetween(markRange[0], markRange[1]) + 1 : 0
	);

	export function getMarkRange() {
		return markRange;
	}

	export function cancel() {
		rangePicking = false;
		rangeAnchor = rangeEnd = undefined;
	}

	export function pickDay(day: DateKey, extend = false): boolean {
		if (!(rangePicking || extend) || !markableEras.length) return false;
		if (!rangePicking || rangeEnd) start();
		if (rangeAnchor) rangeEnd = day;
		else rangeAnchor = day;
		return true;
	}

	export function startForEra(id: string) {
		start(id);
	}

	function start(preferredEraId?: string) {
		rangePicking = true;
		rangeAnchor = rangeEnd = undefined;
		rangeEraId =
			(preferredEraId && markableEras.some((era) => era.id === preferredEraId)
				? preferredEraId
				: undefined) ??
			visibleEras.find((era) => !era.archived)?.id ??
			markableEras[0]?.id ??
			'';
	}

	function apply(marked: boolean) {
		if (!markRange || !rangeEnd || !markableEras.some(({ id }) => id === rangeEraId)) return;
		const dates = datesToMark(...markRange)!.filter(
			(day) => Boolean(eraDays[day]?.[rangeEraId]?.marked) !== marked
		);
		if (dates.length) {
			if (!app.changeEraMarks(rangeEraId, marked ? dates : [], marked ? [] : dates)) return;
			recentMark = { id: rangeEraId, dates, marked };
		}
		cancel();
	}

	function undo() {
		if (!recentMark) return;
		const { id, dates, marked } = recentMark;
		if (app.changeEraMarks(id, marked ? [] : dates, marked ? dates : [])) recentMark = undefined;
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && rangePicking) cancel();
	}}
/>

{#snippet markButton()}
	<button
		class="era-btn-sm era-mark-range"
		type="button"
		aria-label="Mark range"
		aria-expanded={rangePicking}
		onclick={() => (rangePicking ? cancel() : start())}
		title="Mark range (or Shift-click two days)"
	>
		<CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" />
	</button>
{/snippet}

{@render toolbar(markableEras.length ? markButton : undefined)}
{#if rangePicking || recentMark}
	<div class="era-grid-feedback">
		{#if rangePicking}
			<div class="era-range-tools" role="group" aria-label="Mark grid date range">
				<span role="status"
					>{markRange && previewEnd
						? `${formatDate(markRange[0])} – ${formatDate(markRange[1])} (${rangeDayCount} ${rangeDayCount === 1 ? 'day' : 'days'})`
						: rangeAnchor
							? 'Choose the other end'
							: 'Choose two days'}</span
				>
				<select class="era-btn-sm" aria-label="Era to mark" bind:value={rangeEraId}>
					{#each markableEras as era (era.id)}<option value={era.id}>{era.name}</option>{/each}
				</select>
				<button class="era-btn-sm" type="button" disabled={!rangeEnd} onclick={() => apply(true)}>Mark days</button>
				<button class="era-btn-sm" type="button" disabled={!rangeEnd} onclick={() => apply(false)}>Unmark days</button>
				<button class="era-btn-sm" type="button" onclick={cancel}>Cancel</button>
			</div>
		{/if}
		{#if recentMark}
			<div class="era-range-tools">
				<span role="status"
					>{recentMark.marked ? 'Marked' : 'Unmarked'}
					{recentMark.dates.length}
					{recentMark.dates.length === 1 ? 'day' : 'days'}</span
				>
				<button class="era-btn-sm" type="button" onclick={undo}>Undo</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.era-grid-feedback {
		display: grid;
		gap: 6px;
		margin: 4px var(--era-grid-margin, 12px) 6px;
		font-size: 12px;
	}
	.era-range-tools {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 8px;
		min-width: 0;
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
</style>
