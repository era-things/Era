<script lang="ts">
	import { formatDate, relativeDay, yearOf, type CalendarDay, type DateKey } from '../calendar';
	import { eraOverlapPaint, type EraDayColor } from '../timeline-eras';
	let {
		day,
		today,
		selected,
		emoji = '',
		eraColors,
		inRange = false,
		horizontalStep,
		verticalStep,
		onSelect,
		onNavigate
	}: {
		day: CalendarDay;
		today: DateKey;
		selected: DateKey;
		emoji?: string;
		eraColors?: EraDayColor[];
		horizontalStep: number;
		verticalStep: number;
		inRange?: boolean;
		onSelect: (key: DateKey, extend?: boolean) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();
	const dateLabel = $derived(formatDate(day.key));
	const future = $derived(day.key > today);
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
	const eraDetail = $derived(eraColors?.map(({ detail }) => detail).join(' · '));
	const overlapPaint = $derived(
		overlap && eraColors ? eraOverlapPaint(eraColors, future) : undefined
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
			onNavigate(day.key, offsets[event.key]);
		} else if (event.key === 'Home' || event.key === 'End') {
			event.preventDefault();
			onNavigate(yearOf(day.key) + (event.key === 'Home' ? '-01-01' : '-12-31'), 0);
		}
	}
</script>

<button
	type="button"
	id={'day-' + day.key}
	class={[
		'day',
		{
			future,
			'dark-year': yearOf(day.key) % 2 === 0,
			today: day.key === today,
			selected: day.key === selected,
			'range-day': inRange
		}
	]}
	data-era-state={eraState}
	style:--era-fill={overlap ? undefined : eraColor?.color}
	style:--era-overlap-fill={overlapPaint?.fill}
	style:--era-overlap-border={overlapPaint?.border}
	aria-label={dateLabel +
		' · ' +
		relativeDay(day.key, today) +
		(emoji ? ' · ' + emoji : '') +
		(eraDetail ? ' · ' + eraDetail : '')}
	aria-pressed={day.key === selected}
	aria-current={day.key === today ? 'date' : undefined}
	tabindex={day.key === selected ? 0 : -1}
	onclick={(event) => onSelect(day.key, event.shiftKey)}
	onkeydown={navigate}
	>{#if emoji}<span class="day-emoji" aria-hidden="true">{emoji}</span>{/if}</button
>

<style>
	.day {
		--day-shade: var(--year-light);
		--day-border-strength: 22%;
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
		position: relative;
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
		background: color-mix(in srgb, var(--day-shade) 22%, var(--paper));
	}
	.day.future:where([data-era-state]) {
		box-shadow: inset 0.5px 0.5px 1px color-mix(in srgb, var(--ink) 12%, transparent);
	}
	.day[data-era-state]:where(:not(.future, .today)) {
		box-shadow: inset 1px 1px 2px rgb(255 255 255 / 18%);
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
		z-index: 1;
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
