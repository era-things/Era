<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { formatDate, relativeDay, type DateKey } from '../calendar';
	import { eraIconLabel, eraIconName, type EraIcon as IconId } from '../era-icons';
	import EraIcon from './EraIcon.svelte';
	let {
		day,
		x,
		y,
		today,
		selected,
		icon,
		reminderMarked,
		backdropName,
		backdropColor,
		eraLabels,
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
		icon?: IconId;
		reminderMarked: boolean;
		backdropName?: string;
		backdropColor?: string;
		eraLabels?: string[];
		horizontalStep: number;
		verticalStep: number;
		inRange?: boolean;
		onSelect: (key: DateKey, extend?: boolean) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();
	const future = $derived(day > today);
	const label = $derived(
		formatDate(day) +
			' · ' +
			relativeDay(day, today) +
			(icon ? ' · ' + eraIconLabel(eraIconName(icon)) : '') +
			(reminderMarked ? ' · Reminder' : '') +
			(backdropName ? ' · ' + backdropName : '') +
			(eraLabels ? ' · ' + eraLabels.join(' · ') : '')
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
		'day-tile',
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
	style:--backdrop-fill={backdropColor}
	aria-label={label}
	aria-pressed={day === selected}
	aria-current={day === today ? 'date' : undefined}
	tabindex={day === selected ? 0 : -1}
	onclick={(event) => onSelect(day, event.shiftKey)}
	onkeydown={navigate}
>
	{#if icon}
		<span class="day-icon" aria-hidden="true"><EraIcon {icon} /></span>
	{/if}
	{#if reminderMarked}
		<span class="day-reminder" aria-hidden="true"><CircleAlert strokeWidth={3} /></span>
	{/if}
</button>

<style>
	.day {
		--day-shade: var(--backdrop-fill, var(--grid-day-color));
		grid-template-columns: minmax(0, 1fr);
		position: absolute;
		z-index: 1;
		contain: size layout style;
		outline: 0 solid transparent;
		outline-offset: 1px;
	}
	.day.future {
		--day-border-strength: 0%;
		--tile-shadow:
			0 1px 1px color-mix(in srgb, var(--ink) 8%, transparent),
			0 0 0 transparent;
		background: color-mix(in srgb, var(--day-shade) 22%, var(--paper));
		box-shadow:
			var(--tile-shadow),
			inset 0.5px 0.5px 1px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.day.today {
		--day-border-strength: 40%;
		box-shadow: var(--tile-shadow);
	}
	.day:is(.selected, :focus-visible) {
		outline-width: 2px;
		outline-color: var(--ink);
		z-index: 2;
	}
	.day.range-day {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	@media (hover: hover) {
		.day:hover {
			/* Match the resting tile's outer and inset shadow order for interpolation. */
			--pressed-shadow:
				0 0.5px 1px color-mix(in srgb, var(--ink) 14%, transparent),
				0 0 0 transparent,
				inset 0 0 0 var(--cell) color-mix(in srgb, var(--ink) 7%, transparent);
			box-shadow: var(--pressed-shadow);
		}
		.day.range-day:hover {
			box-shadow: inset 0 0 0 2px var(--accent), var(--pressed-shadow);
		}
	}
	.day-icon {
		display: flex;
		color: color-mix(in oklab, var(--day-shade) 83%, black);
		pointer-events: none;
	}
	.day-icon :global(svg) {
		width: calc(var(--cell) * 0.67);
		height: calc(var(--cell) * 0.67);
	}
	.future .day-icon {
		opacity: 0.65;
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
			transition:
				box-shadow var(--shadow-duration, 160ms) ease-out,
				outline-color 140ms ease-out,
				outline-width 140ms ease-out;
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.day:hover {
			--shadow-duration: 90ms;
		}
	}
</style>
