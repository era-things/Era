<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { getAppState } from '../app-state.svelte';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import { reflow } from '../widget-motion';
	import DayEras from './DayEras.svelte';
	import DayLocation from './DayLocation.svelte';
	import DayReminders from './DayReminders.svelte';
	import DayWidgets from './DayWidgets.svelte';
	import EmojiSelector from './EmojiSelector.svelte';

	let {
		selected,
		firstYear,
		lastYear,
		label = 'Selected day',
		remoteRevision = 0,
		onNavigate
	}: {
		selected: DateKey;
		firstYear: number;
		lastYear: number;
		label?: string;
		remoteRevision?: number;
		onNavigate?: (key: DateKey, offset: number) => void;
	} = $props();

	const app = getAppState();
</script>

<aside
	class="day-panel"
	aria-label={label}
	aria-busy={!app.scope.days.includes(selected)}
	use:reflow
>
	<div class="panel-header">
		<EmojiSelector
			day={selected}
			value={app.data.emojis[selected] ?? ''}
			onchange={app.setEmoji}
		/>
		<div class="panel-date" aria-live="polite" aria-atomic="true">
			<h2><time datetime={selected}>{formatDate(selected)}</time></h2>
		</div>
	</div>
	{#if onNavigate}
		<nav class="day-navigation" aria-label="Day navigation">
			<button
				type="button"
				class="era-icon-btn"
				aria-label="Previous day"
				title="Previous day"
				disabled={selected <= String(firstYear).padStart(4, '0') + '-01-01'}
				onclick={() => onNavigate(selected, -1)}
			>
				<ChevronLeft size={16} aria-hidden="true" />
			</button>
			<button
				type="button"
				class="era-icon-btn"
				aria-label="Next day"
				title="Next day"
				disabled={selected >= String(lastYear).padStart(4, '0') + '-12-31'}
				onclick={() => onNavigate(selected, 1)}
			>
				<ChevronRight size={16} aria-hidden="true" />
			</button>
			<span class="panel-relative" aria-live="polite">{relativeDay(selected, app.today)}</span>
		</nav>
	{/if}
	{#if app.scope.days.includes(selected)}
		{#key selected}
			<DayEras day={selected} />
			<DayLocation day={selected} />
			<DayWidgets day={selected} {remoteRevision} />
			<DayReminders {selected} />
		{/key}
	{/if}
</aside>

<style>
	.day-panel {
		min-width: 0;
		overflow: auto;
		border-left: 1px solid var(--line);
		padding: 20px;
	}
	.panel-header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 12px;
		margin-bottom: 16px;
	}
	.panel-date {
		flex: 1 1 140px;
		min-width: 0;
	}
	.day-panel h2 {
		font-size: 15px;
		font-weight: 600;
		line-height: 1.5;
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
		--icon-btn-hover: var(--hover-soft);
		border: 1px solid transparent;
		background: var(--surface-subtle);
	}
	.day-navigation button:hover:not(:disabled) {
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
