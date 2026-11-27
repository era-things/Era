<script lang="ts">
	import Chevron from './Chevron.svelte';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import EmojiSelector from './EmojiSelector.svelte';
	import type { Snippet } from 'svelte';
	import DayReminders from './DayReminders.svelte';
	import type { Reminder } from '../reminders';
	import { reflow } from '../widget-motion';
	let {
		selected,
		today,
		firstYear,
		lastYear,
		label = 'Selected day',
		onNavigate,
		emoji,
		onEmojiChange,
		reminders,
		onManageReminders,
		onCompleteReminder,
		onAddReminder,
		children
	}: {
		selected: DateKey;
		today: DateKey;
		firstYear: number;
		lastYear: number;
		label?: string;
		onNavigate?: (key: DateKey, offset: number) => void;
		emoji: string;
		onEmojiChange: (emoji: string) => void;
		reminders: Reminder[];
		onManageReminders: () => void;
		onCompleteReminder: (id: string, completed: boolean) => void;
		onAddReminder: (text: string) => boolean;
		children: Snippet;
	} = $props();
</script>

<aside class="day-panel" aria-label={label} use:reflow>
	<div class="day-panel-heading">
		<EmojiSelector value={emoji} onchange={onEmojiChange} />
		<div class="panel-date" aria-live="polite" aria-atomic="true">
			<h2><time datetime={selected}>{formatDate(selected)}</time></h2>
		</div>
	</div>
	{#if onNavigate}
		<nav class="day-navigation" aria-label="Day navigation">
			<button
				type="button"
				aria-label="Previous day"
				title="Previous day"
				disabled={selected <= String(firstYear).padStart(4, '0') + '-01-01'}
				onclick={() => onNavigate(selected, -1)}
			>
				<Chevron direction="left" />
			</button>
			<button
				type="button"
				aria-label="Next day"
				title="Next day"
				disabled={selected >= String(lastYear).padStart(4, '0') + '-12-31'}
				onclick={() => onNavigate(selected, 1)}
			>
				<Chevron />
			</button>
			<span class="panel-relative" aria-live="polite">{relativeDay(selected, today)}</span>
		</nav>
	{/if}
	{#key selected}{@render children()}{/key}
	{#key selected}
		<DayReminders
			{reminders}
			{selected}
			onmanage={onManageReminders}
			oncomplete={onCompleteReminder}
			onadd={onAddReminder}
		/>
	{/key}
</aside>

<style>
	.day-panel {
		border-left: 1px solid var(--line);
		padding: 20px;
		overflow: auto;
		min-width: 0;
	}
	.day-panel h2 {
		font-size: 15px;
		font-weight: 600;
		line-height: 1.5;
		margin: 0;
	}
	.day-panel-heading {
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 16px;
	}
	.panel-date {
		min-width: 0;
		flex: 1 1 140px;
	}
	.panel-relative {
		font-size: 12px;
		color: var(--muted);
		margin-left: 4px;
		line-height: 1.4;
	}
	.day-navigation {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;
	}
	.day-navigation button {
		display: grid;
		place-items: center;
		padding: 0;
		background: var(--surface-subtle);
		color: var(--muted);
		border: 1px solid transparent;
		border-radius: 5px;
		width: 28px;
		height: 28px;
	}
	.day-navigation button:hover:not(:disabled) {
		background: var(--hover-soft);
		border-color: var(--line);
		color: var(--accent);
	}
	.day-navigation button:active:not(:disabled) {
		background: #d3dfcf;
	}
	@media (max-width: 560px) {
		.day-panel {
			padding: 12px;
		}
		.day-panel h2 {
			font-size: 13px;
		}
		.panel-relative {
			font-size: 11px;
			flex-basis: 100%;
			margin-left: 0;
		}
		.day-navigation {
			gap: 6px;
		}
	}
</style>
