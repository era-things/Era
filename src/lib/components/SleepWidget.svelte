<script lang="ts">
	import type { WidgetSkin } from '../widgets';
	import { changeSleep, formatSleepTime, parseSleepTime, type Sleep } from '../sleep';
	import DurationInputs from './DurationInputs.svelte';

	let {
		value,
		skin = 'lunar-seal',
		readonly = false,
		onchange
	}: {
		value: Sleep;
		skin?: WidgetSkin<'sleep'>;
		readonly?: boolean;
		onchange: (value: Sleep) => boolean | void;
	} = $props();

	const score = $derived(value.metrics?.score);

	function timeChange(event: Event, field: 'start' | 'end') {
		const input = event.currentTarget as HTMLInputElement;
		const parsed = parseSleepTime(input.value);
		if (input.value.trim() && parsed === null) {
			input.setCustomValidity('Enter a time from 0000 to 2359.');
			input.reportValidity();
			return;
		}
		input.setCustomValidity('');
		const next = changeSleep(value, field, parsed);
		if (onchange(next) !== false) input.value = formatSleepTime(next[field]);
		else input.value = formatSleepTime(value[field]);
	}
</script>

<section
	class="sleep-widget"
	class:lunar-seal={skin === 'lunar-seal'}
	class:has-score={score !== undefined}
	aria-label="Sleep"
>
	{#if skin === 'lunar-seal'}<div class="sky" aria-hidden="true"></div>{/if}
	<svg
		aria-hidden="true"
		viewBox="0 0 24 24"
		width="17"
		height="17"
		fill="none"
		stroke="currentColor"
		stroke-width="1.6"
	>
		{#if skin === 'lunar-seal'}
			<path d="M17 3a9 9 0 1 0 4 15A9 9 0 0 1 17 3Z" fill="currentColor" fill-opacity=".12" />
		{:else}<path d="M20.2 14.2A8.5 8.5 0 0 1 9.8 3.8a8.5 8.5 0 1 0 10.4 10.4Z" />{/if}
	</svg>
	<DurationInputs
		labelPrefix="Sleep"
		value={value.duration}
		maxHours={23}
		{readonly}
		onchange={(duration) => onchange(changeSleep(value, 'duration', duration))}
	/>
	<div class="sleep-times">
		{#each ['start', 'end'] as field, index}
			<input
				type="text"
				inputmode="numeric"
				aria-label={field === 'start' ? 'Sleep start time' : 'Sleep wake-up time'}
				placeholder="--:--"
				value={formatSleepTime(value[field as 'start' | 'end'])}
				maxlength="5"
				spellcheck="false"
				{readonly}
				oninput={(event) => event.currentTarget.setCustomValidity('')}
				onfocus={(event) => event.currentTarget.select()}
				onchange={(event) => timeChange(event, field as 'start' | 'end')}
				onkeydown={(event) => {
					if (event.key === 'Enter') event.currentTarget.blur();
				}}
			/>
			{#if index === 0}<span aria-hidden="true">→</span>{/if}
		{/each}
	</div>
	{#if score !== undefined}
		<span
			class="sleep-score"
			role="meter"
			aria-label="Sleep quality score"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={score}
			aria-valuetext={`${score}%`}>{score}%</span
		>
	{/if}
</section>

<style>
	.sleep-widget {
		--sleep-surface: var(--surface-subtle);
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-width: 0;
		height: 26px;
		padding: 2px 7px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--sleep-surface);
		font-variant-numeric: tabular-nums;
	}
	.sleep-widget:focus-within {
		border-color: var(--accent);
	}
	svg {
		flex: 0 0 16px;
		width: 16px;
		height: 16px;
		color: var(--muted);
	}
	.sleep-times {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		gap: 5px;
		margin-left: auto;
		color: var(--muted);
		font-size: 10px;
	}
	.sleep-times input {
		width: 5ch;
		min-width: 0;
		height: 18px;
		padding: 0;
		border: 0;
		border-radius: 2px;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: 11px;
		line-height: 18px;
		font-variant-numeric: tabular-nums;
	}
	.sleep-times input:focus {
		color: var(--ink);
	}
	.sleep-times input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 0;
	}
	.sleep-times input:invalid {
		outline: 2px solid var(--danger);
	}
	.sleep-times input::placeholder {
		color: var(--muted);
		opacity: 1;
	}
	.has-score {
		gap: 3px;
		padding-inline-end: 0;
	}
	.has-score :global(.duration-inputs) {
		/* Keep the duration aligned with the 8px icon gap in the other time rows. */
		margin-inline-start: 5px;
	}
	.has-score .sleep-times {
		gap: 3px;
	}
	.sleep-score {
		display: flex;
		flex: none;
		align-items: center;
		align-self: stretch;
		margin-block: -2px;
		padding-inline: 2px;
		border-inline-start: 1px solid var(--line);
		border-start-end-radius: inherit;
		border-end-end-radius: inherit;
		background: color-mix(in srgb, var(--muted) 5%, var(--sleep-surface));
		color: color-mix(in srgb, var(--ink) 10%, var(--muted));
		font-size: 11px;
		white-space: nowrap;
	}
	.lunar-seal {
		--ink: #f4efdc;
		--muted: #bdcbdc;
		--accent: #e6d399;
		--sleep-surface: #263750;
		--line: #4a5d7a;
		position: relative;
		isolation: isolate;
		color: var(--ink);
	}
	.lunar-seal .sleep-score {
		color: color-mix(in srgb, var(--accent) 25%, var(--muted));
	}
	.lunar-seal > :not(.sky) {
		position: relative;
		z-index: 1;
	}
	.lunar-seal svg {
		color: var(--accent);
		stroke-width: 1.3;
	}
	.sky {
		position: absolute;
		inset: 0;
		pointer-events: none;
		overflow: hidden;
		border-radius: inherit;
		background:
			radial-gradient(circle at 27% 14%, #e6d3998a 0 0.65px, transparent 1px),
			radial-gradient(circle at 71% 83%, #b7c9e163 0 0.6px, transparent 1px),
			radial-gradient(circle at 89% 19%, #e6d39978 0 0.7px, transparent 1px);
	}
	.sky::after {
		content: '';
		position: absolute;
		width: 84px;
		height: 84px;
		top: -24px;
		left: 144px;
		border: 1px solid #e6d39924;
		border-radius: 50%;
	}
</style>
