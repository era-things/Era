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

<div class="flex-1 overflow-auto p-6 max-[560px]:p-4" id="reminders-panel" role="tabpanel" aria-labelledby="tab-reminders">
	<div class="mx-auto max-w-[984px] max-[720px]:max-w-[480px]">
		<div class="grid grid-cols-[repeat(2,minmax(0,480px))] items-start gap-6 max-[720px]:grid-cols-[minmax(0,480px)]">
			{#each groups as group (group.value)}
				<section class="min-w-0" aria-label={group.label + ' reminders'} use:reflow>
					<div class="mb-2.5 flex items-center justify-between gap-3">
						<h2 class="m-0 text-[13px] font-semibold text-[var(--muted)]">{group.label}</h2>
						<button
							type="button"
							class="era-btn"
							aria-label={'New ' + group.label.toLowerCase() + ' reminder'}
							disabled={creating[group.value]}
							onclick={() => (creating[group.value] = true)}>+ New</button
						>
					</div>
					{#if creating[group.value]}
						<div class="mb-3 border border-[var(--line)]">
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
</div>
