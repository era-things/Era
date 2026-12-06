<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		row,
		axisClass = '',
		bodyClass = '',
		axisStyle,
		bodyStyle,
		dataTrendId,
		axis,
		children
	}: {
		row: number;
		axisClass?: string;
		bodyClass?: string;
		axisStyle?: string;
		bodyStyle?: string;
		dataTrendId?: string;
		axis?: Snippet;
		children: Snippet;
	} = $props();
</script>

{#if axis}
	<div
		class={['timeline-axis', 'track-row', axisClass]}
		style:grid-row={row}
		style={axisStyle}
		aria-hidden="true"
	>
		{@render axis()}
	</div>
{/if}
<div
	class={['timeline-track-body', 'track-row', bodyClass]}
	data-trend-id={dataTrendId}
	style:grid-row={row}
	style={bodyStyle}
>
	{@render children()}
</div>

<style>
	.track-row {
		margin-block-start: 6px;
	}
	.timeline-track-body {
		grid-column: 2;
		min-width: 0;
	}
</style>
