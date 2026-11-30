<script lang="ts">
	import type { Snippet } from 'svelte';
	import { pop } from '../widget-motion';

	let {
		expandable = false,
		rowClass = '',
		row,
		drawer
	}: {
		expandable?: boolean;
		rowClass?: string;
		row: Snippet;
		drawer?: Snippet;
	} = $props();
</script>

{#if expandable}
	<details class="widget-drawer" out:pop>
		<summary class={['widget-row', rowClass]}>{@render row()}</summary>
		{@render drawer?.()}
	</details>
{:else}
	<div class={['widget-row', rowClass]}>{@render row()}</div>
{/if}

<style>
	.widget-drawer,
	div.widget-row {
		grid-area: 1 / 1;
	}
</style>
