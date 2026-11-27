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

<div
	class="flex-1 overflow-auto px-[var(--app-gutter)] py-3"
	id="settings-panel"
	role="tabpanel"
	aria-labelledby="tab-settings"
>
	<div class="flex flex-wrap items-center gap-2">
		<button
			type="button"
			class="era-btn inline-flex items-center gap-1.5"
			disabled={importing}
			onclick={exportData}
		>
			<Download size={16} strokeWidth={1.7} aria-hidden="true" />
			Export data
		</button>
		<button
			type="button"
			class="era-btn inline-flex items-center gap-1.5"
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
	{#if status}<p class="mt-3 text-[13px] text-[var(--muted)]" role="status">{status}</p>{/if}
	{#if error}<p class="mt-3 text-[13px] text-[var(--danger)]" role="alert">{error}</p>{/if}
	{#if pending}
		<div class="mt-3 grid gap-2 border-l-2 border-[var(--accent)] pl-3" role="group" aria-label="Import summary">
			<p class="m-0 text-[13px] text-[var(--muted)]">
				Import data for <strong class="text-[var(--ink)]">{days(pending.preview.days)}</strong>. Existing values will be
				overwritten on
				<strong class="text-[var(--ink)]">{days(pending.preview.overwrittenDays)}</strong>.
			</p>
			{#if pending.preview.overwritesOtherData}
				<p class="m-0 text-[13px] text-[var(--muted)]">
					This also updates existing settings, measure definitions, reminders, or eras.
				</p>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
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
	<div class="mt-4 flex flex-wrap items-center gap-2">
		<label class="inline-flex items-center gap-1 text-[12px]">
			Grid color
			<input
				type="color"
				class="h-7 w-9 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
				value={timelineColor}
				disabled={importing}
				onchange={(event) => app.setTimelineColor(event.currentTarget.value)}
			/>
		</label>
		<span class="inline-flex items-center gap-1 text-[12px]" aria-hidden="true">
			<span class="h-[18px] w-[18px] rounded-[1px] bg-[var(--year-light)]"></span>
			<span class="h-[18px] w-[18px] rounded-[1px] bg-[var(--year-dark)]"></span>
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
</div>
