<script lang="ts">
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import { reflow } from '../widget-motion';
	import ReminderEditor from './ReminderEditor.svelte';
	import ReminderForm from './ReminderForm.svelte';
	import type { Reminder } from '../reminders';

	let { selected }: { selected: DateKey } = $props();
	const app = getAppState();
	const reminders = $derived(app.data.reminders);
	const today = $derived(app.today);
	const groups = [
		{ value: 'once', label: 'One-off' },
		{ value: 'periodic', label: 'Periodic' }
	] as const;
	let creating = $state({ once: false, periodic: false });
	function create(reminder: Reminder, group: 'once' | 'periodic'): boolean {
		if (!app.saveReminder(reminder)) return false;
		creating[group] = false;
		return true;
	}
</script>

<div class="reminders-container">
	<div class="reminders-columns">
		{#each groups as group (group.value)}
			<section aria-label={group.label + ' reminders'} use:reflow>
				<div class="group-header">
					<h2>{group.label}</h2>
					<button
						type="button"
						class="era-btn"
						aria-label={'New ' + group.label.toLowerCase() + ' reminder'}
						disabled={creating[group.value]}
						onclick={() => (creating[group.value] = true)}>+ New</button
					>
				</div>
				{#if creating[group.value]}
					<div class="era-card create-box">
						<ReminderForm
							kind={group.value}
							{selected}
							{today}
							onsave={(reminder) => create(reminder, group.value)}
							oncancel={() => (creating[group.value] = false)}
						/>
					</div>
				{/if}
				{#each reminders.filter( (r) => (group.value === 'once' ? r.period === 'once' : r.period !== 'once') ) as reminder (reminder.id)}
					<ReminderEditor
						{reminder}
						{selected}
						{today}
						onsave={app.saveReminder}
						ondelete={app.deleteReminder}
					/>
				{/each}
			</section>
		{/each}
	</div>
</div>

<style>
	.reminders-container {
		max-width: 984px;
		margin-inline: auto;
	}
	.reminders-columns {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 480px));
		align-items: start;
		gap: 24px;
	}
	section {
		min-width: 0;
	}
	.group-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 10px;
	}
	h2 {
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
	}
	.create-box {
		padding: 0;
		margin-bottom: 12px;
	}
	@media (max-width: 720px) {
		.reminders-container {
			max-width: 480px;
		}
		.reminders-columns {
			grid-template-columns: minmax(0, 480px);
		}
	}
</style>
