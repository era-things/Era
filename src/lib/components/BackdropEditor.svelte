<script lang="ts">
	import { untrack } from 'svelte';
	import {
		BACKDROP_DESCRIPTION_LIMIT,
		BACKDROP_NAME_LIMIT,
		backdropPalette,
		type Backdrop
	} from '../backdrops';
	import type { EraColor } from '../measures';
	import { createResourceId } from '../resource-id';
	import EntityForm from './EntityForm.svelte';

	let {
		backdrop,
		onsave,
		oncancel,
		ondelete
	}: {
		backdrop?: Backdrop;
		onsave: (backdrop: Backdrop) => void;
		oncancel: () => void;
		ondelete?: () => boolean;
	} = $props();

	let name = $state(untrack(() => backdrop?.name ?? ''));
	let description = $state(untrack(() => backdrop?.description ?? ''));
	let palette = $state<EraColor>(untrack(() => backdropPalette(backdrop ?? {}).id));

	function submit() {
		onsave({
			...backdrop,
			id: backdrop?.id ?? createResourceId(),
			name: name.trim(),
			description: description.trim(),
			archived: backdrop?.archived ?? false,
			palette
		});
	}
</script>

<EntityForm
	bind:name
	bind:description
	bind:palette
	nameLimit={BACKDROP_NAME_LIMIT}
	descriptionLimit={BACKDROP_DESCRIPTION_LIMIT}
	descriptionLabel="Backdrop description"
	paletteName="backdrop-color"
	editing={Boolean(backdrop)}
	submitLabel={backdrop ? 'Save changes' : 'Create backdrop'}
	deleteMessage={`Are you sure you want to delete ${backdrop?.name ?? ''} and clear all its days?`}
	deleteLabel="Delete backdrop"
	onsubmit={submit}
	{oncancel}
	{ondelete}
/>
