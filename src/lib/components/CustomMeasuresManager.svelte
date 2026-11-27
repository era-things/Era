<script lang="ts">
	import { paletteFor, type Measure, type PaletteId } from '../measures';
	import { createResourceId } from '../resource-id';
	import { pop, reflow } from '../widget-motion';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import PalettePicker from './PalettePicker.svelte';

	let {
		measures,
		onsave,
		ondelete
	}: {
		measures: Measure[];
		onsave: (measure: Measure) => boolean;
		ondelete: (id: string) => boolean;
	} = $props();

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
		if (onsave({ id: editing ?? createResourceId(), name: trimmed, type, palette }))
			creating = false;
	}
</script>

<div class="manager-heading">
	<h2>Custom measures</h2>
	<button type="button" class="era-btn" onclick={() => edit()}>+ New measure</button>
</div>
{#if creating}
	<form onsubmit={save} class="measure-form">
		<label>Name<input class="era-field" bind:this={nameInput} bind:value={name} maxlength="80" required /></label>
		<label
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
		<div class="form-actions">
			<button class="era-btn era-btn-primary" type="submit">{editing ? 'Save changes' : 'Create measure'}</button
			><button type="button" class="era-btn" onclick={() => (creating = false)}>Cancel</button>
		</div>
	</form>
{/if}
<div class="measure-list" use:reflow>
	{#each measures as measure (measure.id)}
		{@const p = paletteFor(measure.palette)}
		<div class="measure-row" transition:pop>
			<span
				class="palette-strip"
				aria-label={p.name + ' palette'}
				style:--faint={p.faint}
				style:--medium={p.medium}
				style:--bright={p.bright}
			></span>
			<div class="measure-info">
				<strong>{measure.name}</strong><span
					>{measure.type === 'uint' ? 'Number' : 'Boolean'}</span
				>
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
					if (ondelete(measure.id)) {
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
	.manager-heading,
	.measure-list,
	.measure-form {
		max-width: 680px;
		margin-inline: auto;
	}
	.manager-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 20px;
	}
	h2 {
		margin: 0;
		font-size: 17px;
		font-weight: 600;
	}
	.measure-form {
		border: 1px solid var(--line);
		padding: 18px;
		margin-bottom: 20px;
		display: grid;
		gap: 16px;
	}
	.measure-form > label {
		display: grid;
		gap: 6px;
		font-size: 12px;
	}
	.form-actions {
		display: flex;
		gap: 8px;
	}
	.palette-strip {
		display: block;
		width: 54px;
		height: 20px;
		flex-shrink: 0;
		border-radius: 3px;
		background: linear-gradient(to right, var(--faint), var(--medium), var(--bright));
	}
	.measure-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}
	.measure-info {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 3px;
		overflow-wrap: anywhere;
	}
	strong {
		font-weight: 600;
		font-size: 14px;
	}
	.measure-info > span,
	.empty {
		color: var(--muted);
		font-size: 12px;
	}
	@media (max-width: 560px) {
		.measure-row {
			gap: 8px;
		}
		.measure-row > .palette-strip {
			width: 32px;
		}
	}
</style>
