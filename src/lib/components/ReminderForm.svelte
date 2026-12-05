<script lang="ts">
	import { onMount } from 'svelte';
	import { isDateKey, type DateKey } from '../calendar';
	import DatePicker from './DatePicker.svelte';
	import FormActions from './FormActions.svelte';
	import {
		PERIODIC_PERIODS,
		createReminder,
		isReminderLeadDays,
		type Reminder,
		type PeriodicPeriod
	} from '../reminders';
	let {
		reminder,
		kind,
		selected,
		today,
		onsave,
		oncancel,
		ondelete
	}: {
		reminder?: Reminder;
		kind: 'once' | 'periodic';
		selected: DateKey;
		today: DateKey;
		onsave: (reminder: Reminder) => boolean;
		oncancel?: () => void;
		ondelete?: () => void;
	} = $props();
	let draft = $state({
		text: '',
		start: '',
		overrideEmoji: false,
		period: 'weekly' as PeriodicPeriod,
		leadMode: 'days' as 'days' | 'always',
		leadDays: 0 as number | undefined
	});
	let error = $state('');
	let textInput = $state<HTMLTextAreaElement>();
	const savedText = $derived(reminder?.text ?? '');
	const savedStart = $derived(reminder?.start ?? selected);
	const savedOverride = $derived(reminder?.overrideEmoji ?? false);
	const savedPeriod = $derived(reminder?.period ?? 'once');
	const savedLeadDays = $derived(reminder?.leadDays ?? 0);
	function reset() {
		draft = {
			text: savedText,
			start: savedStart,
			overrideEmoji: savedOverride,
			period: savedPeriod === 'once' ? 'weekly' : savedPeriod,
			leadMode: savedLeadDays === 'always' ? 'always' : 'days',
			leadDays: savedLeadDays === 'always' ? 0 : savedLeadDays
		};
		error = '';
	}
	$effect(() => reset());
	onMount(() => {
		if (!reminder) textInput?.focus();
	});
	const period = $derived(kind === 'once' ? 'once' : draft.period);
	const leadDays = $derived(draft.leadMode === 'always' ? 'always' : (draft.leadDays ?? 0));
	const dirty = $derived(
		!reminder ||
			draft.text !== reminder.text ||
			draft.start !== reminder.start ||
			period !== reminder.period ||
			draft.overrideEmoji !== reminder.overrideEmoji ||
			leadDays !== reminder.leadDays
	);
	function save(event: SubmitEvent) {
		event.preventDefault();
		if (!draft.text.trim()) {
			error = 'Enter reminder text.';
			return;
		}
		if (!isDateKey(draft.start)) {
			error = 'Enter a valid starting date.';
			return;
		}
		if (
			!isReminderLeadDays(leadDays) ||
			(draft.overrideEmoji && draft.leadMode === 'days' && draft.leadDays === undefined)
		) {
			error = 'Enter a non-negative whole number of days.';
			return;
		}
		if (
			onsave({
				...(reminder ?? createReminder(draft.text, draft.start, period)),
				text: draft.text.trim(),
				start: draft.start,
				period,
				overrideEmoji: draft.overrideEmoji,
				leadDays
			})
		)
			error = '';
	}
</script>

<form
	onsubmit={save}
	aria-label={reminder
		? 'Edit reminder: ' + reminder.text
		: kind === 'once'
			? 'New one-off reminder'
			: 'New periodic reminder'}
>
	<div class={['fields', kind]}>
		<label class={['era-form-label', kind === 'periodic' && 'full-row']}
			>Text<textarea class="era-field" bind:this={textInput} bind:value={draft.text} rows="1" maxlength="500" required
			></textarea></label
		>
		{#if kind === 'periodic'}<label class="era-form-label"
				>Period<select class="era-field" bind:value={draft.period}
					>{#each PERIODIC_PERIODS as p}<option value={p.value}>{p.label}</option>{/each}</select
				></label
			>{/if}
		<DatePicker label="Starting date" bind:value={draft.start} {today} />
	</div>
	<div class="footer-row">
		<div class="override-controls">
			<label class="override-toggle"
				><input type="checkbox" bind:checked={draft.overrideEmoji} /><span
					>Show on timeline</span
				></label
			>
			{#if draft.overrideEmoji}
				<div class="lead-inputs">
					<select aria-label="Reminder marker timing" class="era-field lead-mode" bind:value={draft.leadMode}
						><option value="days">Days before</option><option value="always">Always</option></select
					>
					{#if draft.leadMode === 'days'}<input
							aria-label="Days before"
							class="era-field lead-days"
							type="number"
							min="0"
							step="1"
							max={Number.MAX_SAFE_INTEGER}
							bind:value={draft.leadDays}
							required
						/>{/if}
				</div>
			{/if}
		</div>
		<FormActions
			class="actions"
			submitLabel={reminder ? 'Save changes' : 'Create reminder'}
			submitDisabled={!dirty}
			onreset={reminder && dirty ? reset : undefined}
			ondelete={reminder ? ondelete : undefined}
			deleteAriaLabel={reminder ? 'Delete reminder: ' + reminder.text : undefined}
			oncancel={reminder ? undefined : oncancel}
		/>
	</div>
	{#if error}<p role="alert" class="era-error">{error}</p>{/if}
</form>

<style>
	form {
		display: grid;
		gap: 12px;
		padding: 12px;
	}
	.fields {
		display: grid;
		gap: 10px;
	}
	.fields.once {
		grid-template-columns: minmax(0, 1fr) 148px;
	}
	.fields.periodic {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.full-row {
		grid-column: 1 / -1;
	}
	textarea.era-field {
		height: 32px;
		resize: vertical;
	}
	.footer-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.override-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font-size: 12px;
	}
	.override-toggle {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	input[type='checkbox'] {
		width: 16px;
		height: 16px;
	}
	.lead-inputs {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.lead-mode {
		width: 112px;
	}
	.lead-days {
		width: 64px;
	}
	.footer-row :global(.actions) {
		margin-left: auto;
	}
</style>
