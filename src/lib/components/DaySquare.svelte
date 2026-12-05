<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import type { TimelineEraDay } from '../timeline-eras';
	import EraStampIcon from './EraStampIcon.svelte';
	let {
		day,
		x,
		y,
		today,
		selected,
		reminderMarked,
		location,
		eraDay,
		compactStamps,
		inRange = false,
		horizontalStep,
		verticalStep,
		onSelect,
		onNavigate
	}: {
		day: DateKey;
		x: number;
		y: number;
		today: DateKey;
		selected: DateKey;
		reminderMarked: boolean;
		location?: { name: string; color: string };
		eraDay?: TimelineEraDay;
		compactStamps: boolean;
		horizontalStep: number;
		verticalStep: number;
		inRange?: boolean;
		onSelect: (key: DateKey, extend?: boolean) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();
	const future = $derived(day > today);
	const stampLimit = $derived(compactStamps ? 1 : 2);
	const visibleStamps = $derived(eraDay?.stamps.slice(0, stampLimit) ?? []);
	const label = $derived(
		formatDate(day) +
			' · ' +
			relativeDay(day, today) +
			(reminderMarked ? ' · Reminder' : '') +
			(location ? ' · ' + location.name : '') +
			(eraDay ? ' · ' + eraDay.labels.join(' · ') : '')
	);

	function navigate(event: KeyboardEvent) {
		const offsets: Record<string, number> = {
			ArrowUp: -verticalStep,
			ArrowDown: verticalStep,
			ArrowLeft: -horizontalStep,
			ArrowRight: horizontalStep
		};
		const offset = offsets[event.key];
		if (typeof offset === 'number' && offset !== 0) {
			event.preventDefault();
			onNavigate(day, offset);
		} else if (event.key === 'Home' || event.key === 'End') {
			event.preventDefault();
			onNavigate(day.slice(0, 4) + (event.key === 'Home' ? '-01-01' : '-12-31'), 0);
		}
	}
</script>

<button
	type="button"
	id={'day-' + day}
	class={[
		'day',
		{
			future,
			today: day === today,
			selected: day === selected,
			'range-day': inRange
		}
	]}
	style:left={x + 'px'}
	style:top={y + 'px'}
	style:--location-fill={location?.color}
	aria-label={label}
	aria-pressed={day === selected}
	aria-current={day === today ? 'date' : undefined}
	tabindex={day === selected ? 0 : -1}
	onclick={(event) => onSelect(day, event.shiftKey)}
	onkeydown={navigate}
>
	{#if visibleStamps.length}
		<span class="day-stamps era-stamp-ink" aria-hidden="true">
			<span class="era-stamps" class:pair={visibleStamps.length === 2}>
				{#each visibleStamps as { id, icon, appearance } (id)}
					<EraStampIcon {icon} {appearance} />
				{/each}
			</span>
			{#if eraDay && eraDay.stamps.length > stampLimit}<span class="era-stamp-overflow"></span>{/if}
		</span>
	{/if}
	{#if reminderMarked}
		<span class="day-reminder" aria-hidden="true"><CircleAlert strokeWidth={3} /></span>
	{/if}
</button>

<style>
	.day {
		--day-shade: var(--location-fill, var(--grid-day-color));
		--day-border-strength: 22%;
		--tile-shadow:
			0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent),
			0 0 0 0.5px color-mix(in srgb, var(--ink) 5%, transparent);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		overflow: hidden;
		width: var(--cell);
		height: var(--cell);
		padding: 0;
		border: 1px solid color-mix(in srgb, var(--ink) var(--day-border-strength), var(--day-shade));
		border-radius: 3px;
		background: var(--day-shade);
		box-shadow:
			var(--tile-shadow),
			inset 1px 1px 2px rgb(255 255 255 / 18%);
		position: absolute;
		z-index: 1;
		contain: size layout style;
	}
	.day.future {
		--day-border-strength: 0%;
		--tile-shadow: 0 1px 1px color-mix(in srgb, var(--ink) 8%, transparent);
		background: color-mix(in srgb, var(--day-shade) 22%, var(--paper));
		box-shadow:
			var(--tile-shadow),
			inset 0.5px 0.5px 1px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.day.today {
		--day-border-strength: 40%;
		box-shadow: var(--tile-shadow);
	}
	.day.selected {
		outline: 2px solid var(--ink);
		outline-offset: 1px;
		z-index: 2;
	}
	.day:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 1px;
		z-index: 2;
	}
	.day:hover {
		box-shadow: inset 0 0 0 1px var(--ink);
	}
	.day.range-day {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	.day-stamps {
		pointer-events: none;
	}
	.era-stamps {
		--stamp-gap: calc(var(--cell) * 0.04);
		display: flex;
		align-items: center;
		gap: var(--stamp-gap);
	}
	.era-stamps.pair {
		--stamp-size: calc(var(--cell) * 0.41);
		--stamp-limit: calc((var(--cell) - 2px - var(--stamp-gap)) / 2);
	}
	.future .day-stamps {
		opacity: 0.65;
	}
	.era-stamp-overflow {
		position: absolute;
		inset-inline-end: 1px;
		bottom: 1px;
		width: clamp(2px, calc(var(--cell) / 9), 4px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: currentColor;
	}
	.day-reminder {
		position: absolute;
		inset-block-start: 1px;
		inset-inline-end: 1px;
		display: flex;
		color: var(--danger);
		pointer-events: none;
	}
	.day-reminder :global(svg) {
		width: max(5px, calc(var(--cell) * 0.32));
		height: max(5px, calc(var(--cell) * 0.32));
	}
	@media (prefers-reduced-motion: no-preference) {
		.day {
			transition: box-shadow 120ms ease-out;
		}
	}
</style>
