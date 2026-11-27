<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import { paletteFor, type Measure, type PaletteId } from '../measures';
	import { createResourceId } from '../resource-id';
	import { pop, reflow } from '../widget-motion';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import PalettePicker from './PalettePicker.svelte';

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

<div class="mx-auto mb-5 flex max-w-[680px] items-center justify-between gap-4">
	<h2 class="m-0 text-[17px] font-semibold">Custom measures</h2>
	<button type="button" class="era-btn" onclick={() => edit()}>+ New measure</button>
</div>
{#if creating}
	<form onsubmit={save} class="mx-auto mb-5 grid max-w-[680px] gap-4 border border-[var(--line)] p-[18px]">
		<label class="grid gap-1.5 text-[12px]"
			>Name<input class="era-field" bind:this={nameInput} bind:value={name} maxlength="80" required /></label
		>
		<label class="grid gap-1.5 text-[12px]"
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
		<div class="flex gap-2">
			<button class="era-btn era-btn-primary" type="submit">{editing ? 'Save changes' : 'Create measure'}</button>
			<button type="button" class="era-btn" onclick={() => (creating = false)}>Cancel</button>
		</div>
	</form>
{/if}
<div class="mx-auto max-w-[680px]" use:reflow>
	{#each measures as measure (measure.id)}
		{@const p = paletteFor(measure.palette)}
		<div class="flex items-center gap-3 border-b border-[var(--line)] py-3.5 max-[560px]:gap-2" transition:pop>
			<span
				class="palette-strip max-[560px]:w-8"
				aria-label={p.name + ' palette'}
				style:--faint={p.faint}
				style:--medium={p.medium}
				style:--bright={p.bright}
			></span>
			<div class="grid min-w-0 flex-1 gap-[3px] [overflow-wrap:anywhere]">
				<strong class="text-[14px] font-semibold">{measure.name}</strong>
				<span class="text-[12px] text-[var(--muted)]">{measure.type === 'uint' ? 'Number' : 'Boolean'}</span>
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
	{#if !measures.length && !creating}<p class="text-[12px] text-[var(--muted)]">No measures yet.</p>{/if}
</div>
