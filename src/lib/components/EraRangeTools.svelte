<script lang="ts">
	import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
	import type { Snippet } from 'svelte';
	import { getAppState } from '../app-state.svelte';
	import { daysBetween, formatDate, type DateKey } from '../calendar';
	import { datesToMark, type Era } from '../eras';

	let {
		preferredEra,
		hoveredDay,
		toolbar
	}: {
		preferredEra?: Era;
		hoveredDay?: DateKey;
		toolbar: Snippet<[markButton?: Snippet]>;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const eraDays = $derived(app.data.eraDays);
	const locations = $derived(app.data.locations);
	const locationDays = $derived(app.data.locationDays);

	type RecentAction =
		| { kind: 'era'; id: string; dates: DateKey[]; marked: boolean }
		| { kind: 'location'; dates: DateKey[]; marked: boolean; previous: [DateKey, string | undefined][] };

	let rangePicking = $state(false);
	let rangeAnchor = $state<DateKey>();
	let rangeEnd = $state<DateKey>();
	let rangeTarget = $state('');
	let recentMark = $state<RecentAction>();

	const markableEras = $derived(eras.filter((era) => !era.archived));
	const markableLocations = $derived(locations.filter((location) => !location.archived));
	const hasTargets = $derived(markableEras.length > 0 || markableLocations.length > 0);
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
		if (!(rangePicking || extend) || !hasTargets) return false;
		if (!rangePicking || rangeEnd) start();
		if (rangeAnchor) rangeEnd = day;
		else rangeAnchor = day;
		return true;
	}

	export function startForEra(id: string) {
		start(`era:${id}`);
	}

	export function startForLocation(id: string) {
		start(`location:${id}`);
	}

	function defaultTarget() {
		const era = preferredEra && !preferredEra.archived ? preferredEra : markableEras[0];
		if (era) return `era:${era.id}`;
		const loc = markableLocations[0];
		return loc ? `location:${loc.id}` : '';
	}

	function start(preferredTarget?: string) {
		rangePicking = true;
		rangeAnchor = rangeEnd = undefined;
		if (preferredTarget?.startsWith('era:')) {
			const id = preferredTarget.slice(4);
			if (markableEras.some((era) => era.id === id)) {
				rangeTarget = preferredTarget;
				return;
			}
		} else if (preferredTarget?.startsWith('location:')) {
			const id = preferredTarget.slice(9);
			if (markableLocations.some((location) => location.id === id)) {
				rangeTarget = preferredTarget;
				return;
			}
		}
		rangeTarget = defaultTarget();
	}

	function apply(marked: boolean) {
		if (!markRange || !rangeEnd || !rangeTarget) return;
		const allDates = datesToMark(...markRange)!;
		if (rangeTarget.startsWith('location:')) {
			const id = rangeTarget.slice(9);
			if (!markableLocations.some((location) => location.id === id)) return;
			const target = marked ? id : null;
			const dates = allDates.filter((day) =>
				marked ? locationDays[day] !== id : locationDays[day] === id
			);
			if (dates.length) {
				const previous = dates.map((day) => [day, locationDays[day]] as [DateKey, string | undefined]);
				if (!app.setLocationDays(target, dates)) return;
				recentMark = { kind: 'location', dates, marked, previous };
			}
			cancel();
			return;
		}
		const id = rangeTarget.slice(4);
		if (!markableEras.some((era) => era.id === id)) return;
		const dates = allDates.filter((day) => Boolean(eraDays[day]?.[id]?.marked) !== marked);
		if (dates.length) {
			if (!app.changeEraMarks(id, marked ? dates : [], marked ? [] : dates)) return;
			recentMark = { kind: 'era', id, dates, marked };
		}
		cancel();
	}

	function undo() {
		if (!recentMark) return;
		if (recentMark.kind === 'era') {
			const { id, dates, marked } = recentMark;
			if (app.changeEraMarks(id, marked ? [] : dates, marked ? dates : [])) recentMark = undefined;
			return;
		}
		const grouped = new Map<string | null, DateKey[]>();
		for (const [day, prev] of recentMark.previous) {
			const key = prev ?? null;
			const list = grouped.get(key) ?? [];
			list.push(day);
			grouped.set(key, list);
		}
		for (const [id, dates] of grouped) {
			if (!app.setLocationDays(id, dates)) return;
		}
		recentMark = undefined;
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

{@render toolbar(hasTargets ? markButton : undefined)}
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
				<select class="era-btn-sm" aria-label="Target to mark" bind:value={rangeTarget}>
					{#if markableEras.length}
						{#if markableLocations.length}
							<optgroup label="Eras">
								{#each markableEras as era (era.id)}<option value={'era:' + era.id}>{era.name}</option>{/each}
							</optgroup>
						{:else}
							{#each markableEras as era (era.id)}<option value={'era:' + era.id}>{era.name}</option>{/each}
						{/if}
					{/if}
					{#if markableLocations.length}
						<optgroup label="Backdrops">
							{#each markableLocations as location (location.id)}
								<option value={'location:' + location.id}>{location.name}</option>
							{/each}
						</optgroup>
					{/if}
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
