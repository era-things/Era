<script lang="ts">
	import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
	import { getAppState } from '../app-state.svelte';
	import { asDate, formatDate, monthDayFormat, type DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import { activeSortedEras, datesToMark, eraPalette, type Era } from '../eras';
	import VisibilityDropdown from './VisibilityDropdown.svelte';

	let {
		visibleEras,
		visibleEraIds,
		previewDay,
		displayedEmojis,
		onResetVisibility,
		onToggleVisibility,
		onIsolateEra
	}: {
		visibleEras: Era[];
		visibleEraIds: ReadonlySet<string>;
		previewDay: DateKey;
		displayedEmojis: DayEmojis;
		onResetVisibility: () => void;
		onToggleVisibility: (id: string) => void;
		onIsolateEra: (id: string) => void;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const eraDays = $derived(app.data.eraDays);

	const selectedEra = $derived(
		visibleEraIds.size === 1 ? eras.find(({ id }) => visibleEraIds.has(id)) : undefined
	);
	const filterLabel = $derived(
		visibleEraIds.size === eras.length ? 'All' : (selectedEra?.name ?? 'Custom')
	);
	const eraOption = (era: Era) => ({ id: era.id, name: era.name, color: eraPalette(era).bright });
	const filterGroups = $derived([
		{ options: activeSortedEras(eras).map(eraOption) },
		...(eras.some(({ archived }) => archived)
			? [{ label: 'Archived', options: eras.filter(({ archived }) => archived).map(eraOption) }]
			: [])
	]);

	let rangePicking = $state(false);
	let rangeAnchor = $state<DateKey>();
	let rangeEnd = $state<DateKey>();
	let rangeEraId = $state('');
	let recentMark = $state<{ id: string; dates: DateKey[]; marked: boolean }>();

	const markableEras = $derived(eras.filter((era) => !era.archived));
	const markRange = $derived<readonly [DateKey, DateKey] | undefined>(
		rangeAnchor && rangeEnd
			? rangeAnchor <= rangeEnd
				? [rangeAnchor, rangeEnd]
				: [rangeEnd, rangeAnchor]
			: rangeAnchor
				? [rangeAnchor, rangeAnchor]
				: undefined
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

	function start() {
		rangePicking = true;
		rangeAnchor = rangeEnd = undefined;
		rangeEraId = visibleEras.find((era) => !era.archived)?.id ?? markableEras[0]?.id ?? '';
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

<div class="era-grid-toolbar">
	{#if markableEras.length}
		<button
			class="era-mark-range"
			type="button"
			aria-label="Mark range"
			aria-expanded={rangePicking}
			onclick={() => (rangePicking ? cancel() : start())}
			title="Mark range (or Shift-click two days)"
		>
			<CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" />
		</button>
	{/if}
	<div class="era-filter-row">
		<VisibilityDropdown
			label={filterLabel}
			accessibleLabel="Eras"
			panelLabel="Visible eras"
			groups={filterGroups}
			visibleIds={visibleEraIds}
			onreset={onResetVisibility}
			ontoggle={onToggleVisibility}
			onisolate={onIsolateEra}
		/>
	</div>
	<div class="era-day-preview" role="group" aria-label="Day preview">
		<time class="preview-date" datetime={previewDay} title={formatDate(previewDay)}
			>{displayedEmojis[previewDay] ?? ''}
			{monthDayFormat.format(asDate(previewDay))}</time
		>
	</div>
</div>
{#if rangePicking || recentMark}
	<div class="era-grid-feedback">
		{#if rangePicking}
			<div class="era-range-tools" role="group" aria-label="Mark grid date range">
				<span role="status"
					>{rangeEnd && markRange
						? formatDate(markRange[0]) + ' – ' + formatDate(markRange[1])
						: rangeAnchor
							? 'Choose the other end'
							: 'Choose two days'}</span
				>
				<select aria-label="Era to mark" bind:value={rangeEraId}>
					{#each markableEras as era (era.id)}<option value={era.id}>{era.name}</option>{/each}
				</select>
				<button type="button" disabled={!rangeEnd} onclick={() => apply(true)}>Mark days</button>
				<button type="button" disabled={!rangeEnd} onclick={() => apply(false)}>Unmark days</button>
				<button type="button" onclick={cancel}>Cancel</button>
			</div>
		{/if}
		{#if recentMark}
			<div class="era-range-tools">
				<span role="status"
					>{recentMark.marked ? 'Marked' : 'Unmarked'}
					{recentMark.dates.length}
					{recentMark.dates.length === 1 ? 'day' : 'days'}</span
				>
				<button type="button" onclick={undo}>Undo</button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.era-grid-toolbar {
		display: grid;
		grid-template-columns: auto minmax(0, 1.2fr) minmax(0, 0.8fr);
		align-items: center;
		gap: 8px;
		margin: 8px var(--era-grid-margin) 3px;
		z-index: 5;
	}
	.era-filter-row {
		grid-column: 2;
		min-width: 0;
	}
	.era-filter-row:first-child {
		grid-column: 1 / 3;
	}
	.era-grid-feedback {
		display: grid;
		gap: 6px;
		margin: 2px var(--era-grid-margin) 6px;
		font-size: 12px;
	}
	.era-range-tools {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 8px;
		min-width: 0;
	}
	.era-day-preview {
		grid-column: 3;
		justify-self: end;
		display: flex;
		align-items: center;
		gap: 5px;
		min-width: 0;
		max-width: 100%;
		min-height: 28px;
		color: var(--muted);
		font-size: 12px;
		white-space: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.preview-date {
		flex: none;
		color: var(--ink);
	}
	.era-mark-range,
	.era-grid-feedback :is(button, select) {
		min-height: 28px;
		padding: 2px 7px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		font-size: 12px;
	}
	.era-mark-range {
		grid-column: 1;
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
	@media (max-width: 640px) {
		.era-grid-toolbar {
			grid-template-columns: auto minmax(0, 1fr) minmax(48px, 15vw);
			gap: 4px;
		}
	}
</style>
