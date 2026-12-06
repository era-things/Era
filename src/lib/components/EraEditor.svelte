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
	import EntityForm from './EntityForm.svelte';
	import IconPicker from './IconPicker.svelte';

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

	function submit() {
		onsave({
			...era,
			id: eraId,
			name: name.trim(),
			description: description.trim(),
			archived: era?.archived ?? false,
			linkedValue,
			palette,
			...(icon ? { icon } : {})
		});
	}
</script>

<EntityForm
	bind:name
	bind:description
	bind:palette
	nameLimit={ERA_NAME_LIMIT}
	descriptionLimit={ERA_DESCRIPTION_LIMIT}
	descriptionLabel="Era description"
	paletteName="era-color"
	editing={Boolean(era)}
	submitLabel={era ? 'Save changes' : 'Create era'}
	deleteMessage={`Are you sure you want to delete ${era?.name ?? ''} and all its marked days?`}
	deleteLabel="Delete era"
	onsubmit={submit}
	{oncancel}
	{ondelete}
>
	{#snippet extra()}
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
	{/snippet}
</EntityForm>
