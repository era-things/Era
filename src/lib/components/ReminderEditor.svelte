<script lang="ts">
	import type { DateKey } from '../calendar';
	import { PERIODIC_PERIODS, type Reminder } from '../reminders';
	import { pop } from '../widget-motion';
	import DeleteConfirm from './DeleteConfirm.svelte';
	import Disclosure from './Disclosure.svelte';
	import ReminderForm from './ReminderForm.svelte';
	let {
		reminder,
		selected,
		today,
		onsave,
		ondelete
	}: {
		reminder: Reminder;
		selected: DateKey;
		today: DateKey;
		onsave: (reminder: Reminder) => boolean;
		ondelete: (id: string) => boolean;
	} = $props();
	let deleting = $state(false);
</script>

<div class="reminder-item" transition:pop>
	<Disclosure card class="reminder-drawer">
		{#snippet summary()}
			<span class="reminder-title">{reminder.text}</span>
			{#if reminder.period !== 'once'}
				<span class="period">{PERIODIC_PERIODS.find((p) => p.value === reminder.period)!.label}</span>
			{/if}
		{/snippet}
		<ReminderForm
			{reminder}
			kind={reminder.period === 'once' ? 'once' : 'periodic'}
			{selected}
			{today}
			{onsave}
			ondelete={() => (deleting = true)}
		/>
		{#if deleting}
			<DeleteConfirm
				message="Delete this reminder?"
				confirmLabel="Delete reminder"
				onconfirm={() => {
					if (ondelete(reminder.id)) deleting = false;
				}}
				oncancel={() => (deleting = false)}
			/>
		{/if}
	</Disclosure>
</div>

<style>
	.reminder-item {
		margin-bottom: 12px;
	}
	.reminder-item :global(.reminder-drawer) {
		padding: 0;
	}
	.reminder-item :global(.reminder-drawer > summary) {
		padding: 10px 12px;
		font-size: 13px;
	}
	.reminder-item :global(.reminder-drawer[open] > summary) {
		border-bottom: 1px solid var(--line);
	}
	.reminder-title {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.period {
		margin-left: auto;
		flex-shrink: 0;
		color: var(--muted);
		font-size: 11px;
	}
</style>
