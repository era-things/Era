<script lang="ts">
	import { formatDate, relativeDay, yearOf, type DateKey } from '../calendar';
	import { eraOverlapPaint, type EraDayColor } from '../timeline-eras';
	let {
		day,
		x,
		y,
		today,
		selected,
		emoji = '',
		locationName,
		eraColors,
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
		emoji?: string;
		locationName?: string;
		eraColors?: EraDayColor[];
		horizontalStep: number;
		verticalStep: number;
		inRange?: boolean;
		onSelect: (key: DateKey, extend?: boolean) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();
	const future = $derived(day > today);
	const overlap = $derived(eraColors !== undefined && eraColors.length > 1);
	const eraColor = $derived(eraColors?.[0]);
	const eraState = $derived(
		!eraColor
			? undefined
			: overlap
				? 'overlap'
				: eraColor.intensity === 0
					? 'marked'
					: eraColor.intensity === 1
						? 'bold'
						: 'graded'
	);
	const overlapPaint = $derived(
		overlap && eraColors ? eraOverlapPaint(eraColors, future) : undefined
	);
	const label = $derived(
		formatDate(day) +
			' · ' +
			relativeDay(day, today) +
			(emoji ? ' · ' + emoji : '') +
			(locationName ? ' · ' + locationName : '') +
			(eraColors?.length ? ' · ' + eraColors.map(({ detail }) => detail).join(' · ') : '')
	);

	function navigate(event: KeyboardEvent) {
		const offsets: Record<string, number> = {
			ArrowUp: -verticalStep,
			ArrowDown: verticalStep,
			ArrowLeft: -horizontalStep,
			ArrowRight: horizontalStep
		};
		if (event.key in offsets) {
			event.preventDefault();
			onNavigate(day, offsets[event.key]);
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
			'dark-year': yearOf(day) % 2 === 0,
			today: day === today,
			selected: day === selected,
			'range-day': inRange
		}
	]}
	data-era-state={eraState}
	style:left={x + 'px'}
	style:top={y + 'px'}
	style:--era-fill={overlap ? undefined : eraColor?.color}
	style:--era-overlap-fill={overlapPaint?.fill}
	style:--era-overlap-border={overlapPaint?.border}
	aria-label={label}
	aria-pressed={day === selected}
	aria-current={day === today ? 'date' : undefined}
	tabindex={day === selected ? 0 : -1}
	onclick={(event) => onSelect(day, event.shiftKey)}
	onkeydown={navigate}
	>{#if emoji}<span class="day-emoji" aria-hidden="true">{emoji}</span>{/if}</button
>

<style>
	.day {
		--day-shade: var(--year-light);
		--day-border-strength: 22%;
		--tile-shadow:
			0 1px 2px color-mix(in srgb, var(--ink) 18%, transparent),
			0 0 0 0.5px color-mix(in srgb, var(--ink) 6%, transparent);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		overflow: hidden;
		width: var(--cell);
		height: var(--cell);
		padding: 0;
		border: 1px solid transparent;
		border-radius: 1px;
		background: var(--day-shade);
		box-shadow: var(--tile-shadow);
		position: absolute;
		z-index: 1;
		contain: size layout style;
	}
	.day.dark-year {
		--day-shade: var(--year-dark);
	}
	.day[data-era-state] {
		--day-shade: var(--era-fill, var(--line));
	}
	.day:is([data-era-state], .today) {
		border-color: color-mix(in srgb, var(--ink) var(--day-border-strength), var(--day-shade));
	}
	.day.future {
		--day-border-strength: 0%;
		--tile-shadow: 0 1px 1px color-mix(in srgb, var(--ink) 8%, transparent);
		background: color-mix(in srgb, var(--day-shade) 22%, var(--paper));
	}
	.day.future:where([data-era-state]) {
		box-shadow:
			var(--tile-shadow),
			inset 0.5px 0.5px 1px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.day[data-era-state]:where(:not(.future, .today)) {
		box-shadow:
			var(--tile-shadow),
			inset 1px 1px 2px rgb(255 255 255 / 18%);
	}
	.day.today {
		--day-border-strength: 40%;
	}
	.day[data-era-state='overlap'] {
		border-color: transparent;
		background-image: var(--era-overlap-fill), var(--era-overlap-border);
		background-origin: border-box;
		background-clip: padding-box, border-box;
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
	.day-emoji {
		font-family: 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif;
		font-size: calc(var(--cell) * 0.75);
		line-height: 1;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.day {
			transition: box-shadow 120ms ease-out;
		}
	}
</style>
