<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Upload from '@lucide/svelte/icons/upload';
	import { getAppState } from '../app-state.svelte';
	import {
		BACKDROP_COLOR_EFFECTS,
		BACKDROP_COLOR_PATTERNS,
		BACKDROP_COLOR_PERIODS,
		backdropCellColor,
		backdropColorEffects,
		backdropColorModes,
		backdropColorPeriods,
		type BackdropColorEffect,
		type BackdropColorMode,
		type BackdropColorPeriod
	} from '../backdrop-color';
	import { addDays } from '../calendar';
	import { serializeDataExport, type BackupPreview } from '../data-export';
	import { backdropPalette } from '../backdrops';
	import { DEFAULT_TIMELINE_COLOR } from '../timeline-color';
	import { TIMELINE_CELL_SIZE, TIMELINE_GAP } from '../timeline-grid';
	import { timelineBackdropFill } from '../timeline-backdrops';
	import { periodStart } from '../timeline-period';

	const app = getAppState();
	const today = $derived(app.today);
	let timelineColorDraft = $state<string>();
	const timelineColor = $derived(timelineColorDraft ?? app.data.timelineColor);
	let variationDraft = $state<number>();
	const variation = $derived(variationDraft ?? app.data.backdropColor.variation);
	const mode = $derived(app.data.backdropColor.mode);
	const period = $derived(app.data.backdropColor.period);
	const effect = $derived(app.data.backdropColor.effect);
	const backdropColorSettings = $derived({ variation, mode, period, effect });
	const previewColor = backdropPalette({}).medium;
	const previewPitch = TIMELINE_CELL_SIZE + TIMELINE_GAP;
	let previewWidth = $state(0);
	let previewHeight = $state(0);
	const fittedTiles = (size: number) => Math.max(1, Math.floor((size + TIMELINE_GAP) / previewPitch));
	const previewColumns = $derived(fittedTiles(previewWidth));
	const previewRows = $derived(fittedTiles(previewHeight));
	const previewBackdropStart = $derived(Math.min(1, previewColumns - 1));
	const previewBackdropColumns = $derived(Math.max(1, previewColumns - 2));
	const previewWeekStarts = $derived.by(() =>
		Array.from({ length: previewBackdropColumns }, (_, column) => {
			if (period === 'month' || period === 'year') {
				const group = Math.floor(column / 2);
				const first = new Date(Date.UTC(
					period === 'year' ? 2021 + group : 2026,
					period === 'month' ? group : 0,
					7
				)).toISOString().slice(0, 10);
				return addDays(periodStart(first, 'week'), (column % 2) * 7);
			}
			return addDays('2026-01-05', column * 7);
		})
	);
	const previewDays = $derived.by(() => {
		return Array.from({ length: previewRows * previewColumns }, (_, i) => {
			const week = previewWeekStarts[i % previewColumns - previewBackdropStart];
			return week ? addDays(week, Math.floor(i / previewColumns) % 7) : undefined;
		});
	});
	let fileInput: HTMLInputElement;
	let importing = $state(false);
	let pending = $state<{ body: string; preview: BackupPreview }>();
	let error = $state('');
	let status = $state('');
	async function exportData() {
		try {
			const blob = new Blob([serializeDataExport(await app.readExport())], {
				type: 'application/json'
			});
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = `era-${today}.json`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			error = '';
		} catch {
			error = 'Could not export data. Try again.';
		}
	}

	async function runImport(message: string, action: () => Promise<string>) {
		importing = true;
		error = '';
		status = message;
		try {
			status = await action();
		} catch (failure) {
			status = '';
			error =
				failure instanceof Error && !(failure instanceof TypeError)
					? failure.message
					: 'Could not import data. Try again.';
		} finally {
			importing = false;
		}
	}

	async function chooseBackup(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || importing) return;

		pending = undefined;
		await runImport('Checking backup…', async () => {
			const body = await file.text();
			pending = { body, preview: await app.previewImport(body) };
			return '';
		});
	}

	async function confirmImport() {
		if (!pending || importing) return;
		const { body, preview } = pending;
		await runImport('Importing…', async () => {
			const updatedPreview = await app.importBackup(body, preview);
			if (updatedPreview) {
				pending = { body, preview: updatedPreview };
				return 'Era data changed. Review the updated import summary.';
			}
			pending = undefined;
			return 'Data imported.';
		});
	}

	const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;
</script>

<section aria-labelledby="settings-customization">
	<h2 id="settings-customization">Customization</h2>
	<div class="customization-layout">
		<div class="customization-controls">
			<div class="grid-color-row">
				<label class="control-heading" for="default-grid-color">Default grid color</label>
				<div class="color-actions">
					<input
						id="default-grid-color"
						type="color"
						value={timelineColor}
						disabled={importing}
						oninput={(event) => (timelineColorDraft = event.currentTarget.value)}
						onchange={(event) => {
							app.setTimelineColor(event.currentTarget.value);
							timelineColorDraft = undefined;
						}}
						onblur={() => (timelineColorDraft = undefined)}
					/>
					<button
						type="button"
						class="era-icon-btn"
						aria-label="Reset grid color"
						title="Reset grid color"
						disabled={importing || timelineColor === DEFAULT_TIMELINE_COLOR}
						onclick={() => {
							timelineColorDraft = undefined;
							app.setTimelineColor(DEFAULT_TIMELINE_COLOR);
						}}
					>
						<RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />
					</button>
				</div>
			</div>
			<label class="variation-control">
				<span class="slider-heading">
					<span class="control-heading">Backdrop color variation</span>
					<span class="slider-value" aria-hidden="true">{Number(variation.toFixed(2))}</span>
				</span>
				<input
					type="range"
					min="0"
					max="1"
					step="0.01"
					value={variation}
					disabled={importing}
					oninput={(event) => (variationDraft = event.currentTarget.valueAsNumber)}
					onchange={(event) => {
						app.setBackdropColor({ variation: event.currentTarget.valueAsNumber });
						variationDraft = undefined;
					}}
				/>
			</label>
			<label class="variation-option">
				Pattern
				<select
					class="era-btn"
					value={mode}
					disabled={importing}
					onchange={(event) =>
						app.setBackdropColor({ mode: event.currentTarget.value as BackdropColorMode })}
				>
					{#each backdropColorModes as option (option)}
						<option value={option}>{BACKDROP_COLOR_PATTERNS[option].label}</option>
					{/each}
				</select>
			</label>
			<label class="variation-option">
				Color by
				<select
					class="era-btn"
					value={period}
					disabled={importing}
					onchange={(event) =>
						app.setBackdropColor({ period: event.currentTarget.value as BackdropColorPeriod })}
				>
					{#each backdropColorPeriods as option (option)}
						<option value={option}>{BACKDROP_COLOR_PERIODS[option].label}</option>
					{/each}
				</select>
			</label>
			<label class="variation-option">
				Color effect
				<select
					class="era-btn"
					value={effect}
					disabled={importing}
					onchange={(event) =>
						app.setBackdropColor({ effect: event.currentTarget.value as BackdropColorEffect })}
				>
					{#each backdropColorEffects as option (option)}
						<option value={option}>{BACKDROP_COLOR_EFFECTS[option].label}</option>
					{/each}
				</select>
			</label>
		</div>
		<figure
			class="grid-preview"
			style:--timeline-color={timelineColor}
			style:--preview-color={previewColor}
			style:--cell={TIMELINE_CELL_SIZE + 'px'}
			style:--preview-gap={TIMELINE_GAP + 'px'}
			style:--preview-columns={previewColumns}
			style:--preview-rows={previewRows}
		>
			<div class="preview-viewport" bind:clientWidth={previewWidth} bind:clientHeight={previewHeight}>
				<div class="preview-tiles" role="img" aria-label="Grid color preview">
					<span
						class="preview-band"
						style:grid-column={`${previewBackdropStart + 1} / span ${previewBackdropColumns}`}
						style:background={timelineBackdropFill(previewColor)}
					></span>
					{#each previewDays as day}
						<span
							class="day-tile"
							class:backdrop-tile={day !== undefined}
							style:--day-shade={day ? backdropCellColor(previewColor, day, backdropColorSettings) : undefined}
						></span>
					{/each}
				</div>
			</div>
			<figcaption class="preview-key">
				<span>Default</span>
				<span class="backdrop-key">Backdrop</span>
			</figcaption>
		</figure>
	</div>
</section>

<section aria-labelledby="settings-data">
	<h2 id="settings-data">Data</h2>
	<div class="row">
		<button type="button" class="era-btn icon-action" disabled={importing} onclick={exportData}>
			<Download size={16} strokeWidth={1.7} aria-hidden="true" />
			Export data
		</button>
		<button
			type="button"
			class="era-btn icon-action"
			disabled={importing}
			onclick={() => fileInput.click()}
		>
			<Upload size={16} strokeWidth={1.7} aria-hidden="true" />
			Import data
		</button>
		<input
			type="file"
			accept=".json,application/json"
			hidden
			bind:this={fileInput}
			onchange={chooseBackup}
		/>
	</div>
	{#if status}<p class="status" role="status">{status}</p>{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if pending}
		<div class="import-summary" role="group" aria-label="Import summary">
			<p>
				Import data for <strong>{days(pending.preview.days)}</strong>. Existing values will be
				overwritten on
				<strong>{days(pending.preview.overwrittenDays)}</strong>.
			</p>
			{#if pending.preview.overwritesOtherData}
				<p>This also updates existing settings, measure definitions, reminders, or eras.</p>
			{/if}
			<div class="row">
				<button type="button" class="era-btn" disabled={importing} onclick={confirmImport}
					>Confirm import</button
				>
				<button
					type="button"
					class="era-btn"
					disabled={importing}
					onclick={() => {
						pending = undefined;
						status = error = '';
					}}>Cancel</button
				>
			</div>
		</div>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: 12px;
		max-width: 46rem;
	}
	section + section {
		margin-top: 20px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	h2 {
		font-size: 15px;
		font-weight: 650;
	}
	.row,
	.icon-action {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.icon-action {
		display: inline-flex;
		gap: 6px;
	}
	.status,
	.error,
	.import-summary {
		font-size: 13px;
		color: var(--muted);
	}
	.error {
		color: var(--danger);
	}
	.import-summary {
		display: grid;
		gap: 8px;
		border-left: 2px solid var(--accent);
		padding-left: 12px;
	}
	strong {
		color: var(--ink);
	}
	.customization-layout {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 16px 24px;
	}
	.customization-controls {
		flex: 1 1 234px;
		min-width: 0;
		max-width: 22rem;
		display: grid;
		gap: 8px;
		font-size: 13px;
	}
	.grid-color-row,
	.slider-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.grid-color-row {
		padding-bottom: 10px;
		border-bottom: 1px solid var(--line);
	}
	.control-heading {
		font-weight: 600;
	}
	.color-actions {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 4px;
	}
	input[type='color'] {
		width: 36px;
		height: 28px;
		padding: 2px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		cursor: pointer;
	}
	.variation-control {
		display: grid;
		padding-block: 2px 3px;
		gap: 4px;
	}
	.variation-option {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 53%);
		align-items: center;
		gap: 8px;
	}
	.variation-option select {
		min-height: 28px;
		padding: 2px 7px;
		background: var(--paper);
	}
	input[type='range'] {
		width: 100%;
		cursor: pointer;
	}
	.slider-value {
		min-width: 4ch;
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.grid-preview {
		flex: 1.4 1 276px;
		min-width: 0;
		max-width: 27rem;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 10px;
		margin: 0;
		padding: 14px 12px 9px;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: color-mix(in srgb, var(--surface-subtle) 65%, var(--paper));
	}
	.preview-tiles {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--preview-columns), var(--cell));
		grid-template-rows: repeat(var(--preview-rows), var(--cell));
		gap: var(--preview-gap);
		width: max-content;
		margin-inline: auto;
	}
	.preview-viewport {
		flex: 1;
		min-height: calc(4 * var(--cell) + 3 * var(--preview-gap));
		contain: size;
	}
	.preview-band {
		position: absolute;
		grid-row: 1 / -1;
		inset: calc(1px - var(--preview-gap)) calc((1px - var(--preview-gap)) / 2);
		border-radius: 5px;
	}
	.preview-tiles .day-tile {
		position: relative;
	}
	.day-tile:not(.backdrop-tile) {
		--day-shade: var(--grid-day-color);
	}
	.preview-key {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		color: var(--muted);
		font-size: 11px;
	}
	.preview-key span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.preview-key span::before {
		content: '';
		width: 8px;
		height: 8px;
		border: 1px solid color-mix(in srgb, var(--ink) 22%, transparent);
		border-radius: 2px;
		background: var(--grid-day-color);
	}
	.preview-key .backdrop-key::before {
		background: var(--preview-color);
	}
</style>
