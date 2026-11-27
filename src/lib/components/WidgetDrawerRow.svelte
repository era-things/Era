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
	<details class="widget-drawer [grid-area:1/1]" out:pop>
		<summary class={['widget-row', rowClass]}>{@render row()}</summary>
		{@render drawer?.()}
	</details>
{:else}
	<div class={['widget-row [grid-area:1/1]', rowClass]}>{@render row()}</div>
{/if}
