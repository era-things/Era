<script module lang="ts">
	const pickerContext = createContext<{ id: string; open: (value: string, choose: (emoji: string) => void) => void }>();
	export const getEmojiPicker = pickerContext[0];
	export const setEmojiPicker = pickerContext[1];
</script>

<script lang="ts">
	import { createContext, onDestroy } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import type Picker from 'emoji-picker-element/picker';
	import emojiDataUrl from 'emoji-picker-element-data/en/emojibase/data.json?url';
	import { normalizeEmoji } from '../day-emojis';

	let { id }: { id: string } = $props();
	let value = $state('');
	let chooseForDay: ((emoji: string) => void) | undefined;
	let loading = $state(false);
	let loadError = $state('');
	let dialog: HTMLDialogElement;
	let pickerHost: HTMLDivElement;
	let picker: Picker | undefined;
	let disposed = false;

	onDestroy(() => {
		disposed = true;
		picker?.remove();
	});

	export function open(current: string, onchange: (emoji: string) => void) {
		value = current;
		chooseForDay = onchange;
		dialog.showModal();
		if (picker) focusSearch();
		else void loadPicker();
	}

	export function close() {
		dialog?.close();
	}

	function choose(value: string) {
		const emoji = normalizeEmoji(value);
		if (emoji === null) return;
		chooseForDay?.(emoji);
		dialog.close();
	}

	function focusSearch() {
		if (!disposed && dialog.open) picker?.shadowRoot?.querySelector<HTMLInputElement>('input')?.focus();
	}

	async function loadPicker() {
		if (loading) return;
		loading = true;
		loadError = '';
		try {
			const { default: EmojiPicker } = await import('emoji-picker-element/picker');
			if (disposed) return;
			const element = new EmojiPicker({ dataSource: emojiDataUrl });
			element.classList.add('light');
			element.addEventListener('emoji-click', (event) => {
				if (!event.detail.unicode) return;
				choose(event.detail.unicode);
				// Refresh Favorites through the picker's existing update hook.
				element.customEmoji = [];
			});
			picker = element;
			pickerHost.replaceChildren(element);
			requestAnimationFrame(focusSearch);
		} catch {
			if (!disposed) loadError = 'Could not load the emoji picker.';
		} finally {
			if (!disposed) loading = false;
		}
	}
</script>

<dialog class="emoji-dialog" bind:this={dialog} {id} aria-labelledby={id + '-title'} onclose={() => { if (!dialog.open) chooseForDay = undefined; }}>
	<header>
		<h3 id={id + '-title'}>Emoji</h3>
		<button type="button" class="clear-button" disabled={!value} onclick={() => choose('')}>Clear emoji</button>
		<button type="button" class="era-icon-btn lg close-button" aria-label="Close emoji picker" onclick={() => dialog.close()}
			><X size={18} strokeWidth={1.75} aria-hidden="true" /></button
		>
	</header>
	{#if loading}<p role="status">Loading emoji…</p>{/if}
	{#if loadError}<p role="alert">{loadError}</p>
		<button type="button" onclick={loadPicker}>Retry</button>{/if}
	<div class="picker-host" bind:this={pickerHost}></div>
</dialog>

<style>
	.emoji-dialog {
		position: fixed;
		inset: 0;
		width: min(360px, calc(100vw - 24px));
		max-height: calc(100dvh - 24px);
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--paper);
		color: var(--ink);
	}
	.emoji-dialog::backdrop {
		background: rgb(0 0 0 / 25%);
	}
	.emoji-dialog header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	h3 {
		font-size: 14px;
		font-weight: 600;
	}
	.clear-button {
		height: 32px;
		border-radius: 3px;
		margin-left: auto;
		font-size: 12px;
	}
	.close-button {
		color: var(--ink);
		font-size: 22px;
	}
	.clear-button:hover:not(:disabled) {
		background: var(--hover);
	}
	.emoji-dialog p {
		font-size: 12px;
	}
	.picker-host :global(emoji-picker) {
		width: 100%;
		height: min(420px, calc(100dvh - 110px));
		--background: var(--paper);
		--border-color: var(--line);
		--button-hover-background: var(--hover);
	}
	@media (max-width: 380px) {
		.picker-host :global(emoji-picker) {
			--num-columns: 7;
			--category-emoji-size: 1.125rem;
		}
	}
</style>
