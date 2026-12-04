<script lang="ts">
	import { untrack } from 'svelte';
	import {
		LOCATION_DESCRIPTION_LIMIT,
		LOCATION_NAME_LIMIT,
		locationPalette,
		type Location
	} from '../locations';
	import type { EraColor } from '../measures';
	import { createResourceId } from '../resource-id';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import FormActions from './FormActions.svelte';
	import MarkdownNote from './MarkdownNote.svelte';
	import PalettePicker from './PalettePicker.svelte';

	let {
		location,
		onsave,
		oncancel,
		ondelete
	}: {
		location?: Location;
		onsave: (location: Location) => void;
		oncancel: () => void;
		ondelete?: () => boolean;
	} = $props();

	let name = $state(untrack(() => location?.name ?? ''));
	let description = $state(untrack(() => location?.description ?? ''));
	let palette = $state<EraColor>(untrack(() => locationPalette(location ?? {}).id));
	let deleting = $state(false);
	const descriptionTooLong = $derived(description.trim().length > LOCATION_DESCRIPTION_LIMIT);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || descriptionTooLong) return;
		onsave({
			...location,
			id: location?.id ?? createResourceId(),
			name: name.trim(),
			description: description.trim(),
			archived: location?.archived ?? false,
			palette
		});
	}
</script>

<form class="era-card" onsubmit={submit}>
	<label class="era-form-label"
		>Name<input class="era-field" required maxlength={LOCATION_NAME_LIMIT} bind:value={name} /></label
	>
	<div class="era-form-label">
		<span>Description</span>
		<MarkdownNote
			value={description}
			options={{ label: 'Description', placeholder: '' }}
			regionLabel="Location description"
			compact
			onchange={(value) => (description = value)}
		/>
		{#if descriptionTooLong}<p role="alert" class="era-error">
				Use {LOCATION_DESCRIPTION_LIMIT} characters or fewer.
			</p>{/if}
	</div>
	<PalettePicker legend="Color" name="location-color" allowCustom bind:value={palette} />
	<FormActions
		submitLabel={location ? 'Save changes' : 'Create location'}
		submitDisabled={!name.trim() || descriptionTooLong}
		ondelete={location && ondelete ? () => (deleting = true) : undefined}
		{oncancel}
	/>
	{#if location && ondelete && deleting}
		<DeleteConfirm
			message={`Are you sure you want to delete ${location.name} and clear all its days?`}
			confirmLabel="Delete location"
			onconfirm={() => {
				if (ondelete()) deleting = false;
			}}
			oncancel={() => (deleting = false)}
		/>
	{/if}
</form>

<style>
	form {
		display: grid;
		gap: 10px;
	}
</style>
