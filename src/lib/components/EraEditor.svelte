<script lang="ts">
	import { untrack } from 'svelte';
	import {
		ERA_DESCRIPTION_LIMIT,
		ERA_LINKED_VALUES,
		ERA_NAME_LIMIT,
		eraPalette,
		type Era,
		type EraLinkedValue
	} from '../eras';
	import type { PaletteId } from '../measures';
	import { createResourceId } from '../resource-id';
	import MarkdownNote from './MarkdownNote.svelte';
	import PalettePicker from './PalettePicker.svelte';

	let {
		era,
		onsave,
		oncancel
	}: {
		era?: Era;
		onsave: (era: Era) => void;
		oncancel: () => void;
	} = $props();

	let name = $state(untrack(() => era?.name ?? ''));
	let description = $state(untrack(() => era?.description ?? ''));
	let palette = $state<PaletteId>(untrack(() => eraPalette(era ?? {}).id));
	let linkedValue = $state<EraLinkedValue>(untrack(() => era?.linkedValue ?? 'none'));
	const descriptionTooLong = $derived(description.trim().length > ERA_DESCRIPTION_LIMIT);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || descriptionTooLong) return;
		onsave({
			...era,
			id: era?.id ?? createResourceId(),
			name: name.trim(),
			description: description.trim(),
			archived: era?.archived ?? false,
			linkedValue,
			palette
		});
	}
</script>

<form onsubmit={submit}>
	<label>Name<input class="era-field" required maxlength={ERA_NAME_LIMIT} bind:value={name} /></label>
	<div class="description-field">
		<span>Description</span>
		<MarkdownNote
			value={description}
			readonly={false}
			options={{ label: 'Description', placeholder: '' }}
			regionLabel="Era description"
			compact
			onchange={(value) => (description = value)}
		/>
		{#if descriptionTooLong}<p role="alert" class="era-error">
				Use {ERA_DESCRIPTION_LIMIT} characters or fewer.
			</p>{/if}
	</div>
	<label>
		Linked value
		<select class="era-field" bind:value={linkedValue}>
			{#each Object.entries(ERA_LINKED_VALUES) as [value, label] (value)}
				<option {value}>{label}</option>
			{/each}
		</select>
	</label>
	<PalettePicker legend="Color" name="era-color" bind:value={palette} />
	<div class="actions">
		<button class="era-btn era-btn-primary" type="submit" disabled={!name.trim() || descriptionTooLong}
			>{era ? 'Save changes' : 'Create era'}</button
		>
		<button class="era-btn" type="button" onclick={oncancel}>Cancel</button>
	</div>
</form>

<style>
	form {
		display: grid;
		gap: 10px;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 4px;
	}
	form > label,
	.description-field {
		display: grid;
		gap: 4px;
		min-width: 0;
		font-size: 12px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.era-btn-primary:disabled {
		opacity: 1;
		background: var(--hover);
		border-color: var(--line);
		color: var(--muted);
	}
</style>
