<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { getAppState } from '../app-state.svelte';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import { reflow } from '../widget-motion';
	import DayEras from './DayEras.svelte';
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
	class="day-panel min-w-0 overflow-auto border-l border-[var(--line)] p-5 max-[560px]:p-3"
	aria-label={label}
	aria-busy={!app.scope.days.includes(selected)}
	use:reflow
>
	<div class="mb-4 flex flex-wrap items-start gap-3">
		<EmojiSelector
			day={selected}
			value={app.data.emojis[selected] ?? ''}
			onchange={app.setEmoji}
		/>
		<div class="panel-date min-w-0 flex-[1_1_140px]" aria-live="polite" aria-atomic="true">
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
				<ChevronLeft size={16} aria-hidden="true" />
			</button>
			<button
				type="button"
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
			<DayWidgets day={selected} {remoteRevision} />
			<DayReminders {selected} />
		{/key}
	{/if}
</aside>

<style>
	.day-panel h2 {
		font-size: 15px;
		font-weight: 600;
		line-height: 1.5;
		margin: 0;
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
