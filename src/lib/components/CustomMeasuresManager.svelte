<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { paletteFor, type Measure, type PaletteId } from '../measures';
	import { createResourceId } from '../resource-id';
	import { pop, reflow } from '../widget-motion';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import FormActions from './FormActions.svelte';
	import PalettePicker from './PalettePicker.svelte';
	import PaletteStrip from './PaletteStrip.svelte';

	const app = getAppState();
	const measures = $derived(app.data.measures.definitions);

	let editing = $state<string | null>(null);
	let creating = $state(false);
	let name = $state('');
	let type = $state<Measure['type']>('uint');
	let palette = $state<PaletteId>('green');
	let error = $state('');
	let deleting = $state<string | null>(null);
	let nameInput = $state<HTMLInputElement>();

	function edit(measure?: Measure) {
		editing = measure?.id ?? null;
		creating = true;
		name = measure?.name ?? '';
		type = measure?.type ?? 'uint';
		palette = measure?.palette ?? 'green';
		error = '';
		deleting = null;
		requestAnimationFrame(() => nameInput?.focus());
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) {
			error = 'Enter a name.';
			return;
		}
		if (
			measures.some(
				(m) => m.id !== editing && m.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase()
			)
		) {
			error = 'A measure with this name already exists.';
			return;
		}
		if (app.saveMeasure({ id: editing ?? createResourceId(), name: trimmed, type, palette }))
			creating = false;
	}
</script>

<div class="measures-header">
	<h2>Custom measures</h2>
	<button type="button" class="era-btn" onclick={() => edit()}>+ New measure</button>
</div>
{#if creating}
	<form class="era-card measure-form" onsubmit={save}>
		<label class="era-form-label"
			>Name<input class="era-field" bind:this={nameInput} bind:value={name} maxlength="80" required /></label
		>
		<label class="era-form-label"
			>Type<select
				class="era-field"
				bind:value={type}
				disabled={editing !== null}
				title={editing ? 'Type is fixed after creation to preserve day values.' : undefined}
			>
				<option value="uint">Number (unsigned integer)</option><option value="boolean"
					>Boolean (true / false)</option
				>
			</select></label
		>
		<PalettePicker legend="Color palette" name="palette" variant="strip" bind:value={palette} />
		{#if error}<p role="alert" class="era-error">{error}</p>{/if}
		<FormActions
			submitLabel={editing ? 'Save changes' : 'Create measure'}
			oncancel={() => (creating = false)}
		/>
	</form>
{/if}
<div class="measure-list" use:reflow>
	{#each measures as measure (measure.id)}
		{@const p = paletteFor(measure.palette)}
		<div class="measure-row" transition:pop>
			<PaletteStrip palette={p} label={p.name + ' palette'} />
			<div class="measure-info">
				<strong>{measure.name}</strong>
				<span>{measure.type === 'uint' ? 'Number' : 'Boolean'}</span>
			</div>
			<button type="button" class="era-btn" aria-label={'Edit ' + measure.name} onclick={() => edit(measure)}
				>Edit</button
			>
			<button
				type="button"
				class="era-btn"
				aria-label={'Delete ' + measure.name}
				onclick={() => (deleting = measure.id)}>Delete</button
			>
		</div>
		{#if deleting === measure.id}
			<DeleteConfirm
				message={`Delete ${measure.name} and all its day values?`}
				confirmLabel="Delete measure"
				onconfirm={() => {
					if (app.deleteMeasure(measure.id)) {
						deleting = null;
						if (editing === measure.id) creating = false;
					}
				}}
				oncancel={() => (deleting = null)}
			/>
		{/if}
	{/each}
	{#if !measures.length && !creating}<p class="empty">No measures yet.</p>{/if}
</div>

<style>
	.measures-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 20px;
	}
	h2 {
		font-size: 17px;
		font-weight: 600;
	}
	.measure-form {
		display: grid;
		gap: 16px;
		margin-bottom: 20px;
		padding: 18px;
	}
	.measure-form :global(.era-form-label) {
		gap: 6px;
	}
	.measure-row {
		display: flex;
		align-items: center;
		gap: 12px;
		border-bottom: 1px solid var(--line);
		padding-block: 14px;
	}
	.measure-info {
		display: grid;
		flex: 1;
		min-width: 0;
		gap: 3px;
		overflow-wrap: anywhere;
	}
	.measure-info strong {
		font-size: 14px;
		font-weight: 600;
	}
	.measure-info span,
	.empty {
		font-size: 12px;
		color: var(--muted);
	}
	@media (max-width: 560px) {
		.measure-row {
			gap: 8px;
		}
		.measure-row :global(.palette-strip) {
			width: 32px;
		}
	}
</style>
