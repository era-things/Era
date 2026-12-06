<script lang="ts">
	import { untrack } from 'svelte';
	import {
		ERA_DESCRIPTION_LIMIT,
		ERA_OWN_VALUES,
		ERA_NAME_LIMIT,
		eraPalette,
		type Era,
		type EraLinkedValue
	} from '../eras';
	import type { EraIcon } from '../era-icons';
	import { ERA_WIDGET_SOURCES } from '../era-widget-values';
	import type { EraColor } from '../measures';
	import { createResourceId } from '../resource-id';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import FormActions from './FormActions.svelte';
	import IconPicker from './IconPicker.svelte';
	import MarkdownNote from './MarkdownNote.svelte';
	import PalettePicker from './PalettePicker.svelte';

	let {
		era,
		onsave,
		oncancel,
		ondelete
	}: {
		era?: Era;
		onsave: (era: Era) => void;
		oncancel: () => void;
		ondelete?: () => boolean;
	} = $props();

	const eraId = untrack(() => era?.id ?? createResourceId());
	let name = $state(untrack(() => era?.name ?? ''));
	let description = $state(untrack(() => era?.description ?? ''));
	let palette = $state<EraColor>(untrack(() => eraPalette(era ?? {}).id));
	let icon = $state<EraIcon | undefined>(untrack(() => era?.icon));
	let linkedValue = $state<EraLinkedValue>(untrack(() => era?.linkedValue ?? 'none'));
	let deleting = $state(false);
	const descriptionTooLong = $derived(description.trim().length > ERA_DESCRIPTION_LIMIT);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim() || descriptionTooLong) return;
		const next: Era = {
			...era,
			id: eraId,
			name: name.trim(),
			description: description.trim(),
			archived: era?.archived ?? false,
			linkedValue,
			palette,
			...(icon ? { icon } : {})
		};
		onsave(next);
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
			<option value="none">None</option>
			<optgroup label="Era value">
				{#each Object.entries(ERA_OWN_VALUES) as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</optgroup>
			<optgroup label="Existing widget">
				{#each ERA_WIDGET_SOURCES as source (source.id)}
					<option value={source.id}>{source.name}</option>
				{/each}
			</optgroup>
		</select>
	</label>
	<IconPicker kind="era" value={icon} onchange={(value) => { icon = value; }} />
	<PalettePicker legend="Color" name="era-color" allowCustom bind:value={palette} />
	<FormActions
		submitLabel={era ? 'Save changes' : 'Create era'}
		submitDisabled={!name.trim() || descriptionTooLong}
		ondelete={era && ondelete ? () => (deleting = true) : undefined}
		{oncancel}
	/>
	{#if era && ondelete && deleting}
		<DeleteConfirm
			message={`Are you sure you want to delete ${era.name} and all its marked days?`}
			confirmLabel="Delete era"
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
