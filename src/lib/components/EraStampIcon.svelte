<script lang="ts">
	import type { EraIcon as IconId } from '../era-icons';
	import type { EraStampAppearance } from '../era-stamp-style';
	import EraIcon from './EraIcon.svelte';

	let { icon, appearance }: { icon?: IconId; appearance: EraStampAppearance } = $props();
	const radians = $derived((appearance.rotation * Math.PI) / 180);
	const rotatedExtent = $derived(Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)));
</script>

<span
	class="era-stamp-icon"
	style:--stamp-scale={appearance.size / 100}
	style:--stamp-extent={rotatedExtent}
	style:--stamp-rotation={appearance.rotation + 'deg'}
	style:opacity={appearance.opacity / 100}
>
	<EraIcon {icon} />
</span>

<style>
	.era-stamp-icon {
		--icon-size: min(
			calc(var(--stamp-size, calc(var(--cell) * 0.67)) * var(--stamp-scale)),
			calc(var(--stamp-limit, calc(var(--cell) - 2px)) / var(--stamp-extent))
		);
		display: grid;
		place-items: center;
		flex: none;
		width: calc(var(--icon-size) * var(--stamp-extent));
		height: calc(var(--icon-size) * var(--stamp-extent));
	}
	.era-stamp-icon :global(svg) {
		width: var(--icon-size);
		height: var(--icon-size);
		transform: rotate(var(--stamp-rotation));
	}
</style>
