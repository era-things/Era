<script lang="ts">
	import Archive from '@lucide/svelte/icons/archive';
	import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
	import CalendarRange from '@lucide/svelte/icons/calendar-range';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { onMount, tick, untrack } from 'svelte';
	import { getAppState } from '../app-state.svelte';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import type { EraHistory, EraSummary } from '../calendar-view';
	import { formatDuration, validTime } from '../duration';
	import { eraWidgetSourceFor } from '../era-widget-values';
	import { eraPalette, eraWidgetStats, isEraValueKind, type Era } from '../eras';
	import { createRemoteQuery } from '../remote-query.svelte';
	import { changeSleep, emptySleep } from '../sleep';
	import { readStorage, writeStorage } from '../storage';
	import type { CounterId, TimeId } from '../widgets';
	import DateRangeForm from './DateRangeForm.svelte';
	import DurationInputs from './DurationInputs.svelte';
	import EraEditor from './EraEditor.svelte';
	import EraHistoryGrid, { type HistoryCellMode } from './EraHistoryGrid.svelte';
	import EraIcon from './EraIcon.svelte';
	import EraStats from './EraStats.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';
	import NumericInput from './NumericInput.svelte';

	const CELL_MODE_STORAGE_KEY = 'era.history-cell-mode';

	let {
		era,
		summary,
		today,
		selectedDay,
		markedToday = false,
		onsave,
		onmark,
		ondelete,
		onselectday,
		onpickrange
	}: {
		era: Era;
		summary?: EraSummary;
		today: DateKey;
		selectedDay?: DateKey;
		markedToday?: boolean;
		onsave: (era: Era) => boolean;
		onmark: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		ondelete?: (id: string) => boolean;
		onselectday?: (day: DateKey) => void;
		onpickrange?: (id: string) => void;
	} = $props();

	const app = getAppState();
	const titleId = $props.id();
	let editing = $state(false);
	let rangeOpen = $state(false);
	let addingValue = $state(false);
	let addButton = $state<HTMLButtonElement>();
	let addPanel = $state<HTMLDivElement>();
	let cellMode = $state<HistoryCellMode>('day');
	const dayCount = $derived(summary?.count ?? 0);
	const palette = $derived(eraPalette(era));
	const source = $derived(eraWidgetSourceFor(era.linkedValue));
	const active = $derived(!era.archived && era.autoMarkedThrough !== undefined);
	const hasTumbler = $derived(era.linkedValue !== 'none' && dayCount > 0);
	const hasHistoryHeader = $derived(hasTumbler || Boolean(source) || dayCount > 0 || !era.archived);
	const isTimeLinked = $derived(era.linkedValue === 'hours' || source?.unit === 'min');

	const history = createRemoteQuery<EraHistory>({ rows: [] }, (signal) => {
		app.revision;
		if (!dayCount) return Promise.resolve({ rows: [] });
		return fetch(`/api/eras/${era.id}/history`, { signal }).then((response) => {
			if (!response.ok) throw new Error('History unavailable');
			return response.json();
		});
	});
	const stats = $derived(
		summary?.stats ??
			(source && history.data.widgetSource === source.id
				? eraWidgetStats(era.linkedValue, history.data.rows)
				: undefined)
	);

	const selectedRow = $derived(
		selectedDay ? history.data.rows.find((row) => row.date === selectedDay) : undefined
	);
	const selectedReading = $derived.by((): {
		value: number | boolean | undefined;
		interpolated?: true;
	} => {
		if (!selectedDay || era.linkedValue === 'none') return { value: undefined };
		if (source) {
			const direct = app.scope.days.includes(selectedDay)
				? source.read(app.data, selectedDay)
				: undefined;
			if (direct !== undefined) return { value: direct };
			if (history.data.widgetSource === source.id && selectedRow?.widgetValue !== undefined) {
				return {
					value: selectedRow.widgetValue,
					interpolated: selectedRow.widgetValueInterpolated
				};
			}
			return { value: undefined };
		}
		if (isEraValueKind(era.linkedValue)) {
			const hasLocal =
				app.scope.days.includes(selectedDay) || Object.hasOwn(app.data.eraDays, selectedDay);
			const value = hasLocal
				? app.data.eraDays[selectedDay]?.[era.id]?.values?.[era.linkedValue]
				: selectedRow?.entry.values?.[era.linkedValue];
			return { value };
		}
		return { value: undefined };
	});
	const selectedValueText = $derived.by(() => {
		const { value, interpolated } = selectedReading;
		if (value === undefined) return '';
		if (source && typeof value === 'number') {
			if (source.id === 'github-commits') {
				return `${source.format(value)} ${value === 1 ? 'commit' : 'commits'}`;
			}
			return source.format(value, interpolated) + (interpolated ? ' (est.)' : '');
		}
		if (typeof value === 'boolean') return value ? 'On' : 'Off';
		return era.linkedValue === 'hours' ? formatDuration(value) : String(value);
	});
	const automatedSelected = $derived(
		Boolean(
			source &&
				source.id !== 'github-commits' &&
				selectedDay &&
				app.data.automated[selectedDay]?.[source.id] !== undefined
		)
	);
	const canLogSelected = $derived(
		Boolean(
			!era.archived &&
				selectedDay &&
				era.linkedValue !== 'none' &&
				era.linkedValue !== 'github-commits' &&
				!automatedSelected
		)
	);

	let lastContext = untrack(() => `${era.id}:${selectedDay ?? ''}`);
	$effect(() => {
		const nextContext = `${era.id}:${selectedDay ?? ''}`;
		if (nextContext !== lastContext) {
			lastContext = nextContext;
			addingValue = false;
		}
	});

	onMount(() => {
		if (readStorage(CELL_MODE_STORAGE_KEY) === 'value') cellMode = 'value';
	});

	function setCellMode(next: HistoryCellMode) {
		cellMode = next;
		writeStorage(CELL_MODE_STORAGE_KEY, next);
	}

	async function toggleAdd() {
		addingValue = !addingValue;
		if (!addingValue) return;
		await tick();
		addPanel?.querySelector<HTMLInputElement>('input')?.focus();
	}

	function saveSelectedTime(minutes: number | null) {
		if (!selectedDay) return false;
		if (era.linkedValue === 'hours') return app.setEraValue(selectedDay, era.id, 'hours', minutes);
		if (era.linkedValue === 'sleep') {
			const current = app.data.sleep[selectedDay] ?? emptySleep();
			return app.setWidgetValue(selectedDay, 'sleep', changeSleep(current, 'duration', minutes));
		}
		if (source?.unit === 'min') {
			return app.setWidgetValue(selectedDay, era.linkedValue as TimeId, minutes);
		}
		return false;
	}

	const QUICK_TIME_DELTAS = [
		{ minutes: 15, label: '+15m' },
		{ minutes: 30, label: '+30m' },
		{ minutes: 60, label: '+1h' }
	] as const;

	function addSelectedTime(deltaMinutes: number) {
		if (!selectedDay) return;
		const current =
			typeof selectedReading.value === 'number' && !selectedReading.interpolated
				? selectedReading.value
				: 0;
		const max = era.linkedValue === 'sleep' ? 1439 : 1440;
		saveSelectedTime(Math.min(max, current + deltaMinutes));
	}

	function saveSelectedNumber(value: number | null) {
		if (!selectedDay) return;
		if (era.linkedValue === 'number') {
			app.setEraValue(selectedDay, era.id, 'number', value);
		} else if (era.linkedValue === 'weight' || era.linkedValue === 'steps') {
			app.setWidgetValue(selectedDay, era.linkedValue as CounterId, value);
		}
	}

	function clearSelectedValue() {
		if (!selectedDay) return;
		if (isEraValueKind(era.linkedValue)) {
			app.setEraValue(selectedDay, era.id, era.linkedValue, null);
		} else if (isTimeLinked) {
			saveSelectedTime(null);
		} else if (era.linkedValue === 'weight' || era.linkedValue === 'steps') {
			saveSelectedNumber(null);
		}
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

	{#if hasHistoryHeader || stats || rangeOpen || dayCount || (era.linkedValue !== 'none' && selectedDay)}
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
				<EraHistoryGrid
					{era}
					{palette}
					{cellMode}
					{selectedDay}
					{onselectday}
					{history}
					id={titleId + '-days'}
				/>
			{/if}
			{#if era.linkedValue !== 'none' && selectedDay}
				<div class="selected-day-section" role="group" aria-label="Selected day value">
					<div class="selected-day-row">
						<div class="selected-day-info">
							<time
								class="selected-day-age"
								datetime={selectedDay}
								title={formatDate(selectedDay)}
							>
								{relativeDay(selectedDay, today)}
							</time>
							{#if selectedValueText}
								<span class="selected-day-sep" aria-hidden="true">·</span>
								<span class="selected-day-value">{selectedValueText}</span>
							{/if}
						</div>
						{#if canLogSelected}
							<button
								bind:this={addButton}
								type="button"
								class={['era-icon-btn sm add-value-btn', addingValue && 'open']}
								aria-label={isTimeLinked ? 'Add time' : 'Edit value'}
								title={isTimeLinked ? 'Add time' : 'Edit value'}
								aria-expanded={addingValue}
								onclick={toggleAdd}
							>
								<Plus size={14} aria-hidden="true" />
							</button>
						{/if}
					</div>
					{#if addingValue && canLogSelected}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							bind:this={addPanel}
							class="selected-day-editor"
							onkeydown={(event) => {
								if (event.key === 'Escape') {
									event.preventDefault();
									addingValue = false;
									addButton?.focus();
								} else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
									event.preventDefault();
									const input = event.target;
									if (!input.closest('.duration-inputs')) input.blur();
									if (input.validity.valid) {
										addingValue = false;
										queueMicrotask(() => addButton?.focus());
									}
								}
							}}
						>
							{#if isTimeLinked}
								{@const currentMinutes =
									typeof selectedReading.value === 'number' && !selectedReading.interpolated
										? selectedReading.value
										: null}
								{@const maxMinutes = era.linkedValue === 'sleep' ? 1439 : 1440}
								<DurationInputs
									labelPrefix={era.name}
									value={currentMinutes}
									maxHours={era.linkedValue === 'sleep' ? 23 : 24}
									placeholder="0"
									validateDuration={(next) =>
										next !== null &&
										(era.linkedValue === 'sleep' ? next < 0 || next > 1439 : !validTime(next))
											? 'Enter a valid duration.'
											: undefined}
									onchange={saveSelectedTime}
								/>
								<div class="quick-time-chips" role="group" aria-label="Quick add time">
									{#each QUICK_TIME_DELTAS as { minutes, label } (minutes)}
										<button
											type="button"
											class="era-btn-sm quick-time-chip"
											disabled={(currentMinutes ?? 0) >= maxMinutes}
											onclick={() => addSelectedTime(minutes)}>{label}</button
										>
									{/each}
								</div>
							{:else if era.linkedValue === 'boolean'}
								<label class="selected-boolean">
									<input
										type="checkbox"
										checked={selectedReading.value === true}
										onchange={(event) =>
											app.setEraValue(selectedDay, era.id, 'boolean', event.currentTarget.checked)}
									/>
									<span>{selectedReading.value === true ? 'On' : 'Off'}</span>
								</label>
							{:else}
								<div class="selected-number-wrap">
									<NumericInput
										mode={era.linkedValue === 'steps'
											? 'uint'
											: era.linkedValue === 'weight'
												? 'nonneg'
												: 'number'}
										class="era-field selected-number-input"
										ariaLabel={era.name}
										value={typeof selectedReading.value === 'number' && !selectedReading.interpolated
											? selectedReading.value
											: null}
										onchange={saveSelectedNumber}
									/>
								</div>
							{/if}
							{#if selectedReading.value !== undefined && !selectedReading.interpolated}
								<button
									type="button"
									class="era-icon-btn sm clear-value-btn"
									aria-label="Clear value"
									title="Clear value"
									onclick={clearSelectedValue}
								>
									<X size={13} strokeWidth={1.75} aria-hidden="true" />
								</button>
							{/if}
						</div>
					{/if}
				</div>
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
	.selected-day-section {
		display: grid;
		gap: 8px;
		margin-top: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--line);
	}
	.selected-day-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 24px;
		font-size: 12px;
	}
	.selected-day-info {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 6px;
		min-width: 0;
	}
	.selected-day-age,
	.selected-day-sep {
		color: var(--muted);
	}
	.selected-day-value {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.add-value-btn.open {
		background: var(--hover);
		color: var(--accent);
	}
	.selected-day-editor {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		padding: 6px 8px;
		border-radius: 4px;
		background: var(--surface-subtle);
	}
	.selected-day-editor :global(.duration-inputs) {
		height: auto;
		gap: 6px;
	}
	.selected-day-editor :global(.duration-inputs label) {
		gap: 3px;
	}
	.selected-day-editor :global(.duration-inputs input.era-inline-input) {
		width: 3.2ch;
		min-width: 3.2ch;
		max-width: 3.2ch;
		height: 26px;
		padding: 0 4px;
		border: 1px solid var(--field-border);
		border-radius: 3px;
		background: var(--paper);
		font-size: 14px;
		line-height: 24px;
		text-align: center;
	}
	.selected-day-editor :global(.duration-inputs input.era-inline-input:focus-visible) {
		outline-offset: 1px;
	}
	.selected-day-editor :global(.duration-inputs input.era-inline-input::placeholder) {
		color: color-mix(in srgb, var(--muted) 50%, transparent);
	}
	.quick-time-chips {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-inline-start: auto;
	}
	.quick-time-chip {
		min-height: 24px;
		padding: 1px 6px;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.clear-value-btn {
		margin-inline-start: auto;
	}
	.quick-time-chips + .clear-value-btn {
		margin-inline-start: 0;
	}
	.selected-boolean {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
	}
	.selected-boolean input {
		width: 15px;
		height: 15px;
		accent-color: var(--era-color);
	}
	.selected-number-wrap :global(.selected-number-input) {
		width: 96px;
		min-height: 28px;
		padding: 3px 6px;
		font-variant-numeric: tabular-nums;
	}
</style>
