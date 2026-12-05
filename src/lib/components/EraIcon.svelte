<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import spriteUrl from 'lucide-static/sprite.svg?url';
	import { DEFAULT_ERA_ICON, eraIconName, type EraIcon } from '../era-icons';

	let {
		icon = DEFAULT_ERA_ICON,
		size = 16,
		strokeWidth = 2.8
	}: { icon?: EraIcon; size?: number; strokeWidth?: number } = $props();
	const name = $derived(eraIconName(icon));
</script>

{#if icon === DEFAULT_ERA_ICON}
	<Bookmark {size} {strokeWidth} aria-hidden="true" />
{:else}
	<svg
		class={'lucide-icon lucide lucide-' + name}
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width={strokeWidth}
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<use href={spriteUrl + '#' + name} />
	</svg>
{/if}
