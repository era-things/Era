<script lang="ts">
	import { onMount } from 'svelte';
	import type { renderMarkdownPreview } from '../markdown-preview';

	let {
		value,
		compact = false,
		regionLabel = 'Day notes'
	}: { value: string; compact?: boolean; regionLabel?: string } = $props();
	let render = $state<typeof renderMarkdownPreview>();
	const html = $derived(render?.(value));

	onMount(() => {
		let disposed = false;
		void import('../markdown-preview').then(
			({ renderMarkdownPreview }) => {
				if (!disposed) render = renderMarkdownPreview;
			},
			() => {} // Keep the text visible if the formatting chunk fails to load.
		);
		return () => {
			disposed = true;
		};
	});
</script>

<section class="markdown-preview" class:compact aria-label={regionLabel}>
	{#if html !== undefined}
		{@html html}
	{:else}
		<span class="plain-text">{value}</span>
	{/if}
</section>

<style>
	.markdown-preview {
		min-width: 0;
		min-height: 96px;
		max-height: 400px;
		overflow: auto;
		overflow-wrap: anywhere;
		border: 1px solid transparent;
		border-radius: 6px;
		background: var(--surface-subtle);
		font-size: 13px;
	}
	.compact {
		min-height: 0;
		background: transparent;
	}
	.plain-text {
		white-space: pre-wrap;
	}
	.markdown-preview :global(:is(h1, h2, h3, h4, h5, h6)) {
		font-weight: 600;
	}
	.markdown-preview :global(h1) {
		font-size: 1.25em;
	}
	.markdown-preview :global(h2) {
		font-size: 1.12em;
	}
	.markdown-preview :global(p + p) {
		margin-top: 0.6em;
	}
	.markdown-preview :global(a) {
		color: var(--accent);
		text-decoration: underline;
	}
	.markdown-preview :global(ul) {
		list-style: disc;
		padding-inline-start: 1.5em;
	}
	.markdown-preview :global(ol) {
		list-style: decimal;
		padding-inline-start: 1.5em;
	}
	.markdown-preview :global(.task) {
		list-style: none;
	}
	.markdown-preview :global(input[type='checkbox']) {
		accent-color: var(--accent);
	}
	.markdown-preview :global(blockquote) {
		border-inline-start: 2px solid var(--muted);
		padding-inline-start: 0.75em;
	}
	.markdown-preview :global(pre) {
		overflow: auto;
		padding: 0.4em;
		background: var(--surface-subtle);
	}
</style>
