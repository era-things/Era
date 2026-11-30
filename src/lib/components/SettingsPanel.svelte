<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import Upload from '@lucide/svelte/icons/upload';
	import { getAppState } from '../app-state.svelte';
	import { serializeDataExport, type BackupPreview } from '../data-export';
	import { DEFAULT_TIMELINE_COLOR } from '../timeline-color';

	const app = getAppState();
	const today = $derived(app.today);
	const timelineColor = $derived(app.data.timelineColor);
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

<div class="row">
	<button
		type="button"
		class="era-btn icon-action"
		disabled={importing}
		onclick={exportData}
	>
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
<div class="row color-row">
	<label class="color-label">
		Grid color
		<input
			type="color"
			value={timelineColor}
			disabled={importing}
			onchange={(event) => app.setTimelineColor(event.currentTarget.value)}
		/>
	</label>
	<span class="swatches" aria-hidden="true">
		<span class="swatch-light"></span>
		<span class="swatch-dark"></span>
	</span>
	{#if timelineColor !== DEFAULT_TIMELINE_COLOR}
		<button
			type="button"
			class="era-btn"
			disabled={importing}
			onclick={() => app.setTimelineColor(DEFAULT_TIMELINE_COLOR)}>Reset grid color</button
		>
	{/if}
</div>

<style>
	.row,
	.icon-action,
	.color-label,
	.swatches {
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
		margin-top: 12px;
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
	.color-row {
		margin-top: 16px;
	}
	.color-label,
	.swatches {
		display: inline-flex;
		gap: 4px;
		font-size: 12px;
	}
	input[type='color'] {
		width: 36px;
		height: 28px;
		padding: 2px;
		border: 1px solid var(--line);
		border-radius: 4px;
		cursor: pointer;
	}
	.swatch-light,
	.swatch-dark {
		width: 18px;
		height: 18px;
		border-radius: 1px;
	}
	.swatch-light {
		background: var(--year-light);
	}
	.swatch-dark {
		background: var(--year-dark);
	}
</style>
