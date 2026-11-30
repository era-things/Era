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
	import FormActions from './FormActions.svelte';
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

<form class="era-card" onsubmit={submit}>
	<label class="era-form-label"
		>Name<input class="era-field" required maxlength={ERA_NAME_LIMIT} bind:value={name} /></label
	>
	<div class="era-form-label">
		<span>Description</span>
		<MarkdownNote
			value={description}
			options={{ label: 'Description', placeholder: '' }}
			regionLabel="Era description"
			compact
			onchange={(value) => (description = value)}
		/>
		{#if descriptionTooLong}<p role="alert" class="era-error">
				Use {ERA_DESCRIPTION_LIMIT} characters or fewer.
			</p>{/if}
	</div>
	<label class="era-form-label">
		Linked value
		<select class="era-field" bind:value={linkedValue}>
			{#each Object.entries(ERA_LINKED_VALUES) as [value, label] (value)}
				<option {value}>{label}</option>
			{/each}
		</select>
	</label>
	<PalettePicker legend="Color" name="era-color" bind:value={palette} />
	<FormActions
		submitLabel={era ? 'Save changes' : 'Create era'}
		submitDisabled={!name.trim() || descriptionTooLong}
		{oncancel}
	/>
</form>

<style>
	form {
		display: grid;
		gap: 10px;
	}
</style>
