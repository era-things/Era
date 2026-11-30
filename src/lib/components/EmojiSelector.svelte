<script lang="ts">
	import Smile from '@lucide/svelte/icons/smile';
	import type { DateKey } from '../calendar';
	import { getEmojiPicker } from './EmojiPickerDialog.svelte';

	let { day, value, onchange }: { day: DateKey; value: string; onchange: (day: DateKey, emoji: string) => void } = $props();
	const picker = getEmojiPicker();

	function openPicker() {
		const target = day;
		picker.open(value, (emoji) => onchange(target, emoji));
	}
</script>

<button
	type="button"
	class="era-icon-btn lg emoji-button"
	aria-label="Choose emoji"
	title={value ? 'Change emoji (' + value + ')' : 'Choose emoji'}
	aria-haspopup="dialog"
	aria-controls={picker.id}
	onclick={openPicker}
>
	{#if value}{value}{:else}
		<Smile class="emoji-placeholder" size={20} strokeWidth={1.5} aria-hidden="true" />
	{/if}
</button>

<style>
	.emoji-button {
		border: 1px solid var(--line);
		background: var(--paper);
		color: var(--ink);
		font: 22px/1 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif;
	}
	.emoji-button :global(.emoji-placeholder) {
		color: var(--muted);
		opacity: 0.65;
	}
</style>
