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
	class={['preview-root', hasSkins && 'has-skins']}
	style:--preview-height={definition.placement === 'time' ? '26px' : '52px'}
	role="group"
	aria-label={definition.name + ' appearance'}
>
	<div class="preview-box" role="img" aria-label={definition.name + ' appearance preview'}>
		<div class="preview-stage" inert>
			{#if definition.compact}
				{#key settings.skin}<div class="preview-slide" in:slide={direction} out:slide={-direction}>
						<div class="preview-compact"><BuiltInWidget widget={sample} /></div>
					</div>{/key}
			{:else}<BuiltInWidget widget={sample} />{/if}
		</div>
	</div>
	{#if hasSkins}<div class="skin-controls">
			{#each [-1, 1] as step}
				{#if step === 1}<span class="skin-name" aria-live="polite"
						>{definition.skins.find(({ id }) => id === settings.skin)?.name}</span
					>{/if}
				<button
					class="era-icon-btn lg"
					type="button"
					aria-label={`${step < 0 ? 'Previous' : 'Next'} ${definition.name} appearance`}
					onclick={() => cycle(step)}
					>{#if step < 0}<ChevronLeft size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}</button
				>
			{/each}
		</div>{/if}
</div>

<style>
	.preview-root {
		display: grid;
		width: 100%;
		grid-template-rows: minmax(var(--preview-height), auto);
	}
	.preview-root.has-skins {
		grid-template-rows: minmax(var(--preview-height), auto) 32px;
	}
	.preview-box {
		width: 100%;
		min-width: 0;
	}
	.preview-stage {
		position: relative;
		display: grid;
		align-items: center;
		min-height: var(--preview-height);
		overflow: hidden;
	}
	.preview-slide {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	.preview-compact {
		width: min(148px, 100%);
	}
	.skin-controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}
	.skin-name {
		min-width: 56px;
		text-align: center;
		font-size: 12px;
		color: var(--muted);
	}
</style>
