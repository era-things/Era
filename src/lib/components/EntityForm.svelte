<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { EraColor } from '../measures';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import FormActions from './FormActions.svelte';
	import MarkdownNote from './MarkdownNote.svelte';
	import PalettePicker from './PalettePicker.svelte';

	let {
		name = $bindable(''),
		description = $bindable(''),
		palette = $bindable<EraColor>('green'),
		nameLimit,
		descriptionLimit,
		descriptionLabel,
		paletteName,
		editing,
		submitLabel,
		deleteMessage,
		deleteLabel,
		extra,
		onsubmit,
		oncancel,
		ondelete
	}: {
		name: string;
		description: string;
		palette: EraColor;
		nameLimit: number;
		descriptionLimit: number;
		descriptionLabel: string;
		paletteName: string;
		editing: boolean;
		submitLabel: string;
		deleteMessage: string;
		deleteLabel: string;
		extra?: Snippet;
		onsubmit: () => void;
		oncancel: () => void;
		ondelete?: () => boolean;
	} = $props();

	let deleting = $state(false);
	const descriptionTooLong = $derived(description.trim().length > descriptionLimit);
	const invalid = $derived(!name.trim() || descriptionTooLong);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (invalid) return;
		onsubmit();
	}
</script>

<form class="era-card" onsubmit={submit}>
	<label class="era-form-label"
		>Name<input class="era-field" required maxlength={nameLimit} bind:value={name} /></label
	>
	<div class="era-form-label">
		<span>Description</span>
		<MarkdownNote
			value={description}
			options={{ label: 'Description', placeholder: '' }}
			regionLabel={descriptionLabel}
			compact
			onchange={(value) => (description = value)}
		/>
		{#if descriptionTooLong}<p role="alert" class="era-error">
				Use {descriptionLimit} characters or fewer.
			</p>{/if}
	</div>
	{@render extra?.()}
	<PalettePicker legend="Color" name={paletteName} allowCustom bind:value={palette} />
	<FormActions
		{submitLabel}
		submitDisabled={invalid}
		ondelete={editing && ondelete ? () => (deleting = true) : undefined}
		{oncancel}
	/>
	{#if editing && ondelete && deleting}
		<DeleteConfirm
			message={deleteMessage}
			confirmLabel={deleteLabel}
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
