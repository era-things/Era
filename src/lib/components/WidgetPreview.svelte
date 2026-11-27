<script lang="ts">
	import { fly } from 'svelte/transition';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import {
		type Widget,
		type WidgetSettings,
		type WidgetInstance,
		type WidgetSkin
	} from '../widgets';
	import { reducedMotion } from '../widget-motion';
	import BuiltInWidget from './BuiltInWidget.svelte';
	let {
		definition,
		settings,
		onchange
	}: { definition: Widget; settings: WidgetSettings; onchange: (skin: WidgetSkin) => void } =
		$props();
	let direction = $state(1);
	const hasSkins = $derived(definition.skins.length > 1);
	const sample = $derived({
		id: definition.id,
		kind: definition.kind,
		definition,
		skin: settings.skin,
		value: definition.sample
	} as WidgetInstance);
	function cycle(next: number) {
		direction = next;
		const index = definition.skins.findIndex(({ id }) => id === settings.skin);
		onchange(
			definition.skins[(index + next + definition.skins.length) % definition.skins.length].id
		);
	}
	function slide(node: Element, shift: number) {
		return fly(node, {
			x: `${shift * 100}%`,
			duration: reducedMotion() ? 0 : 240,
			opacity: 1
		});
	}
</script>

<div
	class={[
		'grid w-full',
		hasSkins ? 'grid-rows-[minmax(var(--preview-height),auto)_32px]' : 'grid-rows-[minmax(var(--preview-height),auto)]'
	]}
	style:--preview-height={definition.placement === 'time' ? '26px' : '52px'}
	role="group"
	aria-label={definition.name + ' appearance'}
>
	<div class="w-full min-w-0" role="img" aria-label={definition.name + ' appearance preview'}>
		<div class="preview-stage relative grid min-h-(--preview-height) items-center overflow-hidden" inert>
			{#if definition.compact}
				{#key settings.skin}<div class="preview-slide absolute inset-0 grid place-items-center" in:slide={direction} out:slide={-direction}>
						<div class="w-[min(148px,100%)]"><BuiltInWidget widget={sample} /></div>
					</div>{/key}
			{:else}<BuiltInWidget widget={sample} />{/if}
		</div>
	</div>
	{#if hasSkins}<div class="flex items-center justify-center gap-2">
			{#each [-1, 1] as step}
				{#if step === 1}<span class="min-w-14 text-center text-[12px] text-muted" aria-live="polite"
						>{definition.skins.find(({ id }) => id === settings.skin)?.name}</span
					>{/if}
				<button
					class="grid size-8 place-items-center rounded border-0 bg-transparent p-0 text-muted hover:bg-hover"
					type="button"
					aria-label={`${step < 0 ? 'Previous' : 'Next'} ${definition.name} appearance`}
					onclick={() => cycle(step)}
					>{#if step < 0}<ChevronLeft size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}</button
				>
			{/each}
		</div>{/if}
</div>
