<script lang="ts">
	import { tick } from 'svelte';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import X from '@lucide/svelte/icons/x';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { createReminder, reminderOccursOn } from '../reminders';
	import { pop, reflow } from '../widget-motion';

	let { selected }: { selected: DateKey } = $props();
	const app = getAppState();
	const reminders = $derived(app.data.reminders.filter((r) => reminderOccursOn(r, selected)));
	let adding = $state(false);
	let text = $state('');
	let input = $state<HTMLInputElement>();
	async function open() {
		adding = true;
		await tick();
		input?.focus();
	}
	function close() {
		adding = false;
		text = '';
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (text.trim() && app.saveReminder(createReminder(text.trim(), selected))) {
			close();
		}
	}
</script>

<section class="day-reminders" aria-label="Day reminders">
	<header>
		<h3>Reminders</h3>
		<div class="actions">
			<button
				type="button"
				class="era-icon-btn"
				aria-label="Manage reminders"
				title="Manage reminders"
				onclick={() => app.showView('reminders')}
			>
				<SlidersHorizontal size={14} strokeWidth={1.6} aria-hidden="true" />
			</button>
			<button
				type="button"
				class="era-icon-btn add-button"
				aria-label="Add reminder"
				title="Add reminder"
				onclick={open}>+</button
			>
		</div>
	</header>
	{#if adding}
		<form onsubmit={submit}>
			<input
				class="era-field reminder-input"
				bind:this={input}
				bind:value={text}
				aria-label="Reminder name"
				placeholder="Reminder"
				maxlength="500"
				required
				onkeydown={(event) => {
					if (event.key === 'Escape') close();
				}}
			/>
			<button type="submit" class="era-btn-sm text-button" disabled={!text.trim()}>Add</button>
			<button type="button" class="era-icon-btn" aria-label="Cancel new reminder" onclick={close}
				><X size={15} strokeWidth={1.75} aria-hidden="true" /></button
			>
		</form>
	{/if}
	{#if reminders.length}<ul use:reflow transition:pop>
			{#each reminders as reminder (reminder.id)}
				{@const completed = reminder.completedDates.includes(selected)}
				<li class:completed transition:pop>
					<span>{reminder.text}</span><button
						class="era-btn-sm completion-button"
						type="button"
						aria-label={(completed ? 'Reopen ' : 'Mark done: ') + reminder.text}
						onclick={() => app.completeReminder(selected, reminder.id, !completed)}
						>{completed ? 'Undo' : 'Done'}</button
					>
				</li>
			{/each}
		</ul>{/if}
</section>

<style>
	.day-reminders {
		--icon-btn-hover: var(--hover-soft);
		margin-top: 24px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	h3 {
		font-size: 12px;
		font-weight: 600;
	}
	.actions {
		display: flex;
		gap: 4px;
	}
	.add-button {
		background: var(--surface-subtle);
		color: var(--ink);
		font-size: 20px;
	}
	form {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 8px;
	}
	.reminder-input {
		flex: 1;
		font-size: 13px;
	}
	.text-button {
		border-color: transparent;
		background: transparent;
		color: var(--accent);
	}
	ul {
		margin-top: 4px;
	}
	li {
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: 8px;
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
		font-size: 13px;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	li > span {
		flex: 1;
		min-width: 48px;
		white-space: pre-wrap;
	}
	.completed > span {
		color: var(--muted);
		text-decoration: line-through;
	}
	.completion-button {
		flex-shrink: 0;
		color: var(--muted);
		font-size: 11px;
	}
</style>
