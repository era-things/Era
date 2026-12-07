<script lang="ts">
	import Archive from '@lucide/svelte/icons/archive';
	import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
	import CalendarRange from '@lucide/svelte/icons/calendar-range';
	import Pencil from '@lucide/svelte/icons/pencil';
	import { onMount } from 'svelte';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import type { EraHistory, EraSummary } from '../calendar-view';
	import { eraWidgetSourceFor } from '../era-widget-values';
	import { eraPalette, eraWidgetStats, type Era } from '../eras';
	import { createRemoteQuery } from '../remote-query.svelte';
	import { readStorage, writeStorage } from '../storage';
	import DateRangeForm from './DateRangeForm.svelte';
	import EraEditor from './EraEditor.svelte';
	import EraHistoryGrid, { type HistoryCellMode } from './EraHistoryGrid.svelte';
	import EraIcon from './EraIcon.svelte';
	import EraStats from './EraStats.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';

	const CELL_MODE_STORAGE_KEY = 'era.history-cell-mode';

	let {
		era,
		summary,
		today,
		markedToday = false,
		onsave,
		onmark,
		ondelete,
		onpickrange
	}: {
		era: Era;
		summary?: EraSummary;
		today: DateKey;
		markedToday?: boolean;
		onsave: (era: Era) => boolean;
		onmark: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		ondelete?: (id: string) => boolean;
		onpickrange?: (id: string) => void;
	} = $props();

	const app = getAppState();
	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let cellMode = $state<HistoryCellMode>('day');
	const dayCount = $derived(summary?.count ?? 0);
	const palette = $derived(eraPalette(era));
	const source = $derived(eraWidgetSourceFor(era.linkedValue));
	const active = $derived(!era.archived && era.autoMarkedThrough !== undefined);
	const hasTumbler = $derived(era.linkedValue !== 'none' && dayCount > 0);
	const hasHistoryHeader = $derived(hasTumbler || Boolean(source) || dayCount > 0 || !era.archived);

	const history = createRemoteQuery<EraHistory>(
		{ rows: [] },
		(signal) => {
			app.revision;
			if (!dayCount) return null;
			return fetch(`/api/eras/${era.id}/history`, { signal }).then((response) => {
				if (!response.ok) throw new Error('History unavailable');
				return response.json();
			});
		},
		{ clearOnDisable: true }
	);
	const stats = $derived(
		summary?.stats ??
			(source && history.data.widgetSource === source.id
				? eraWidgetStats(era.linkedValue, history.data.rows)
				: undefined)
	);

	onMount(() => {
		if (readStorage(CELL_MODE_STORAGE_KEY) === 'value') cellMode = 'value';
	});

	function setCellMode(next: HistoryCellMode) {
		cellMode = next;
		writeStorage(CELL_MODE_STORAGE_KEY, next);
	}

	function toggleArchive() {
		if (onsave({ ...era, archived: !era.archived, autoMarkedThrough: undefined }))
			rangeOpen = false;
	}
</script>

<article
	class="era-card"
	aria-labelledby={titleId}
	style:--era-color={palette.bright}
	style:--era-faint={palette.faint}
>
	<div class="era-heading">
		<h2 id={titleId} class="era-title">
			<EraIcon icon={era.icon} size={16} /><span>{era.name}</span>
		</h2>
		<div class="era-actions">
			{#if !era.archived}
				<label class={['era-toggle', active && 'checked']}>
					<input
						type="checkbox"
						checked={era.autoMarkedThrough !== undefined}
						onchange={(event) =>
							onsave({
								...era,
								autoMarkedThrough: event.currentTarget.checked ? today : undefined
							})}
					/>
					Active
				</label>
			{/if}
			<button
				type="button"
				class="era-icon-btn"
				aria-label="Edit"
				title="Edit"
				disabled={editing}
				onclick={() => (editing = true)}
			>
				<Pencil size={14} aria-hidden="true" />
			</button>
			<button
				type="button"
				class="era-icon-btn"
				aria-label={era.archived ? 'Restore' : 'Archive'}
				title={era.archived ? 'Restore' : 'Archive'}
				onclick={toggleArchive}
			>
				{#if era.archived}
					<ArchiveRestore size={14} aria-hidden="true" />
				{:else}
					<Archive size={14} aria-hidden="true" />
				{/if}
			</button>
		</div>
	</div>
	{#if active && !markedToday}
		<div class="active-note">
			<button type="button" class="era-btn-sm" onclick={() => onmark(era.id, [today], [])}
				>Mark today</button
			>
		</div>
	{/if}
	{#if editing}
		<EraEditor
			{era}
			onsave={(next) => {
				if (onsave(next)) editing = false;
			}}
			oncancel={() => (editing = false)}
			ondelete={ondelete
				? () => {
						if (!ondelete(era.id)) return false;
						editing = false;
						return true;
					}
				: undefined}
		/>
	{:else if era.description}
		<MarkdownPreview value={era.description} compact regionLabel="Era description" />
	{/if}

	{#if hasHistoryHeader || stats || rangeOpen || dayCount}
		<section class="history" aria-label="Era history">
			{#if hasHistoryHeader}
				<div class="era-heading">
					<div class="history-summary">
						{#if hasTumbler}
							<div class="cell-mode-control" role="group" aria-label="Cell display">
								<button
									type="button"
									aria-pressed={cellMode === 'day'}
									onclick={() => setCellMode('day')}>Date</button
								>
								<button
									type="button"
									aria-pressed={cellMode === 'value'}
									onclick={() => setCellMode('value')}>Value</button
								>
							</div>
						{/if}
					</div>
					<div class="history-meta">
						{#if source}<span class="history-source">{source.name}</span>{/if}
						{#if source && dayCount}<span class="history-sep" aria-hidden="true">·</span>{/if}
						{#if dayCount}<span class="history-count">{dayCount} {dayCount === 1 ? 'day' : 'days'}</span>{/if}
						{#if !era.archived}
							<button
								type="button"
								class="era-icon-btn range-btn"
								aria-label="Mark date range"
								title="Mark date range"
								aria-expanded={rangeOpen}
								onclick={() => (rangeOpen = !rangeOpen)}
							>
								<CalendarRange size={15} aria-hidden="true" />
							</button>
						{/if}
					</div>
				</div>
			{/if}
			<EraStats
				{era}
				{dayCount}
				{stats}
				idPrefix={titleId}
			/>
			{#if rangeOpen}
				<DateRangeForm
					{today}
					submitLabel="Mark days"
					clearLabel="Unmark days"
					onsubmit={(dates, marked) => {
						const ok = onmark(era.id, marked ? dates : [], marked ? [] : dates);
						if (ok) rangeOpen = false;
						return ok;
					}}
					onpickrange={onpickrange
						? () => {
								rangeOpen = false;
								onpickrange(era.id);
							}
						: undefined}
				/>
			{/if}
			{#if dayCount}
				<EraHistoryGrid {era} {palette} {cellMode} {history} id={titleId + '-days'} />
			{/if}
		</section>
	{/if}
</article>

<style>
	.era-card {
		display: grid;
		gap: 10px;
		min-width: 0;
	}
	.era-heading,
	.history-summary,
	.era-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}
	.era-heading {
		justify-content: space-between;
	}
	.era-actions {
		flex: none;
		gap: 4px;
	}
	h2 {
		font-size: 15px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.era-title {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.era-title :global(svg) {
		flex: none;
	}
	.era-toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-inline-end: 2px;
		font-size: 12px;
	}
	.era-toggle input {
		accent-color: var(--era-color);
	}
	.era-toggle.checked {
		padding: 2px 7px;
		border: 1px solid color-mix(in srgb, var(--era-color) 42%, var(--line));
		border-radius: 4px;
		background: var(--era-faint);
	}
	.active-note {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		color: var(--muted);
	}
	.history {
		margin-top: 6px;
	}
	.history-summary,
	.history-meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
	}
	.history-meta {
		margin-inline-start: auto;
	}
	.history-source,
	.history-sep,
	.history-count {
		color: var(--muted);
		font-size: 12px;
	}
	.history-count {
		font-variant-numeric: tabular-nums;
	}
	.cell-mode-control {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--line);
		border-radius: 4px;
	}
	.cell-mode-control button {
		height: 22px;
		padding-inline: 7px;
		border-radius: 2px;
		font-size: 11px;
		color: var(--muted);
	}
	.cell-mode-control button:hover,
	.cell-mode-control button[aria-pressed='true'] {
		background: var(--hover);
		color: var(--ink);
	}
	.cell-mode-control button[aria-pressed='true'] {
		font-weight: 650;
	}
	.range-btn[aria-expanded='true'] {
		background: var(--hover);
		color: var(--accent);
	}
</style>
