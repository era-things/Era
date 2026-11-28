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
	class="emoji-button"
	aria-label="Choose emoji"
	title={value ? 'Change emoji (' + value + ')' : 'Choose emoji'}
	aria-haspopup="dialog"
	aria-controls={picker.id}
	onclick={openPicker}
>
	{#if value}{value}{:else}
		<Smile class="text-[var(--muted)] opacity-65" size={20} strokeWidth={1.5} aria-hidden="true" />
	{/if}
</button>

<style>
	.emoji-button {
		display: grid;
		place-items: center;
		width: 32px;
		border: 1px solid var(--line);
		border-radius: 3px;
		background: var(--paper);
		padding: 0;
		height: 32px;
		flex-shrink: 0;
		font: 22px/1 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif;
	}
	.emoji-button:hover {
		background: var(--hover);
	}
</style>
