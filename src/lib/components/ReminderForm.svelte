<script lang="ts">
	import { onMount } from 'svelte';
	import { isDateKey, type DateKey } from '../calendar';
	import DatePicker from './DatePicker.svelte';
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
	class="grid gap-3 p-3"
	onsubmit={save}
	aria-label={reminder
		? 'Edit reminder: ' + reminder.text
		: kind === 'once'
			? 'New one-off reminder'
			: 'New periodic reminder'}
>
	<div class={['grid gap-2.5', kind === 'once' ? 'grid-cols-[minmax(0,1fr)_148px]' : 'grid-cols-2']}>
		<label class={['era-form-label', kind === 'periodic' && 'col-span-full']}
			>Text<textarea class="era-field h-8 resize-y" bind:this={textInput} bind:value={draft.text} rows="1" maxlength="500" required
			></textarea></label
		>
		{#if kind === 'periodic'}<label class="era-form-label"
				>Period<select class="era-field" bind:value={draft.period}
					>{#each PERIODIC_PERIODS as p}<option value={p.value}>{p.label}</option>{/each}</select
				></label
			>{/if}
		<DatePicker label="Starting date" bind:value={draft.start} {today} />
	</div>
	<div class="flex flex-wrap items-center gap-2.5">
		<div class="flex flex-wrap items-center gap-2 text-[12px]">
			<label class="flex cursor-pointer items-center gap-2"
				><input class="size-4 accent-accent" type="checkbox" bind:checked={draft.overrideEmoji} /><span
					>Override emoji with ❗</span
				></label
			>
			{#if draft.overrideEmoji}
				<div class="flex items-center gap-2">
					<select aria-label="Show override" class="era-field w-28" bind:value={draft.leadMode}
						><option value="days">Days before</option><option value="always">Always</option></select
					>
					{#if draft.leadMode === 'days'}<input
							aria-label="Days before"
							class="era-field w-16"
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
		<div class="ml-auto flex flex-wrap gap-2">
			<button type="submit" class="era-btn era-btn-primary" disabled={!dirty}
				>{reminder ? 'Save changes' : 'Create reminder'}</button
			>
			{#if reminder}
				{#if dirty}<button type="button" class="era-btn" onclick={reset}>Reset</button>{/if}
				{#if ondelete}<button
						type="button"
						class="era-btn"
						aria-label={'Delete reminder: ' + reminder.text}
						onclick={ondelete}>Delete</button
					>{/if}
			{:else if oncancel}<button type="button" class="era-btn" onclick={oncancel}>Cancel</button>{/if}
		</div>
	</div>
	{#if error}<p role="alert" class="era-error">{error}</p>{/if}
</form>
