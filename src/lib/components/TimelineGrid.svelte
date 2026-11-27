<script lang="ts">
	import {
		addDays,
		asDate,
		daysBetween,
		daysInRange,
		weekdayOffset,
		yearOf,
		type DateKey
	} from '../calendar';
	import type { ViewMode } from '../view-state';
	import type { DayEmojis } from '../day-emojis';
	import type { Era, EraDays } from '../eras';
	import { timelineEraColors } from '../timeline-eras';
	import { weeklyHours } from '../weekly-hours';
	import type { HourWidget, HourWidgetData } from '../widgets';
	import DaySquare from './DaySquare.svelte';
	import WeeklyHours from './WeeklyHours.svelte';

	let {
		firstYear,
		lastYear,
		dayLimit,
		today,
		selected,
		hoveredDay,
		mode,
		cellSize,
		emojis,
		eras,
		eraDays,
		widgetData,
		hourWidgets,
		markRange,
		onSelect,
		onhoverday,
		onNavigate
	}: {
		firstYear: number;
		lastYear: number;
		dayLimit?: number;
		today: DateKey;
		selected: DateKey;
		hoveredDay?: DateKey;
		mode: ViewMode;
		cellSize: number;
		emojis: DayEmojis;
		eras?: Era[];
		eraDays: EraDays;
		widgetData: HourWidgetData;
		hourWidgets: HourWidget[];
		markRange?: readonly [DateKey, DateKey];
		onSelect: (key: DateKey, extend?: boolean) => void;
		onhoverday: (key?: DateKey) => void;
		onNavigate: (key: DateKey, offset: number) => void;
	} = $props();
	let verticalGrid = $state<HTMLDivElement>();
	let verticalColumns = $state(28);
	let chartWeek = $state<DateKey>();
	const range = $derived(daysInRange(firstYear, lastYear));
	const days = $derived.by(() => {
		if (dayLimit === undefined || dayLimit >= range.length) return range;
		const center = Math.floor(dayLimit / 2);
		const selectedIndex = daysBetween(range[0].key, selected);
		const todayIndex = daysBetween(range[0].key, today);
		const recentStart = Math.max(0, Math.min(todayIndex - center, range.length - dayLimit));
		const start =
			selectedIndex >= recentStart && selectedIndex < recentStart + dayLimit
				? recentStart
				: Math.max(0, Math.min(selectedIndex - center, range.length - dayLimit));
		return range.slice(start, start + dayLimit);
	});
	const firstVisibleYear = $derived(yearOf(days[0].key));
	const lastVisibleYear = $derived(yearOf(days[days.length - 1].key));
	const padding = $derived(weekdayOffset(days[0].key));
	const weekCount = $derived(Math.ceil((padding + days.length) / 7));
	const years = $derived(
		Array.from({ length: lastVisibleYear - firstVisibleYear + 1 }, (_, index) => ({
			year: firstVisibleYear + index,
			offset: Math.max(
				0,
				daysBetween(days[0].key, String(firstVisibleYear + index).padStart(4, '0') + '-01-01')
			)
		}))
	);
	const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
	const months = $derived.by(() => {
		const first = days[0].key;
		const last = days[days.length - 1].key;
		const month = asDate(first);
		month.setUTCDate(1);
		const labels: { date: DateKey; column: number; label?: string; year?: number }[] = [];
		for (let date = month.toISOString().slice(0, 10); date <= last;) {
			const offset = Math.max(0, daysBetween(first, date));
			const january = month.getUTCMonth() === 0;
			labels.push({
				date,
				column: Math.floor((padding + offset) / 7) + 1,
				label: january ? undefined : monthFormat.format(month),
				year: offset === 0 || january ? month.getUTCFullYear() : undefined
			});
			month.setUTCMonth(month.getUTCMonth() + 1);
			date = month.toISOString().slice(0, 10);
		}
		return labels;
	});
	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	const eraColors = $derived(eras?.length ? timelineEraColors(eras, eraDays) : undefined);
	const widgetSleep = $derived(widgetData.sleep);
	const widgetTime = $derived(widgetData.time);
	const automatedWidgets = $derived(widgetData.automated);
	const hours = $derived(
		mode === 'horizontal' &&
			(hourWidgets.length || eras?.some((era) => era.linkedValue === 'hours'))
			? weeklyHours(
					eras ?? [],
					eraDays,
					hourWidgets.length
						? { sleep: widgetSleep, time: widgetTime, automated: automatedWidgets }
						: undefined,
					hourWidgets,
					days[0].key,
					days[days.length - 1].key
				)
			: undefined
	);
	const hoveredWeek = $derived(
		chartWeek ?? (hoveredDay && addDays(hoveredDay, -weekdayOffset(hoveredDay)))
	);
	const hoveredWeekIndex = $derived(hoveredWeek ? (hours?.weeks.indexOf(hoveredWeek) ?? -1) : -1);

	function dayButton(target: EventTarget | null) {
		return target instanceof Element ? target.closest<HTMLButtonElement>('.day') : null;
	}

	function nearestGapDay(event: MouseEvent) {
		const grid = event.currentTarget as HTMLDivElement;
		const { left, top } = grid.getBoundingClientRect();
		const pitch = cellSize + parseFloat(getComputedStyle(grid).columnGap);
		const x = (event.clientX - left - cellSize / 2) / pitch;
		const y = (event.clientY - top - cellSize / 2) / pitch;
		const horizontal = mode === 'horizontal';
		const [major, minor] = horizontal ? [x, y] : [y, x];
		const stride = horizontal ? 7 : verticalColumns;
		const first = horizontal ? padding : 0;
		const last = first + days.length - 1;
		const group = Math.floor(major);
		let nearest: DateKey | undefined;
		let nearestDistance = Infinity;
		// Include neighbors so partial weeks or rows can resolve to a real day.
		for (
			let candidate = Math.max(0, group - 1);
			candidate <= Math.min(Math.floor(last / stride), group + 2);
			candidate++
		) {
			const base = candidate * stride;
			const offset = Math.min(
				stride - 1,
				last - base,
				Math.max(0, first - base, Math.round(minor))
			);
			const distance = (major - candidate) ** 2 + (minor - offset) ** 2;
			if (distance < nearestDistance) {
				nearestDistance = distance;
				nearest = days[base + offset - first].key;
			}
		}
		return nearest;
	}

	function selectGap(event: MouseEvent) {
		if (dayButton(event.target)) return;
		const day = nearestGapDay(event);
		if (!day) return;
		(event.currentTarget as HTMLDivElement)
			.querySelector<HTMLButtonElement>('#day-' + day)
			?.focus({ preventScroll: true });
		onSelect(day, event.shiftKey);
	}

	function hoverGrid(event: PointerEvent) {
		if (event.pointerType !== 'mouse') return;
		onhoverday(dayButton(event.target)?.id.slice(4) ?? nearestGapDay(event));
	}

	$effect(() => {
		cellSize;
		if (!verticalGrid) return;
		const grid = verticalGrid;
		const updateColumns = () => {
			verticalColumns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
		};
		updateColumns();
		const observer = new ResizeObserver(updateColumns);
		observer.observe(grid);
		return () => observer.disconnect();
	});
</script>

{#if mode === 'horizontal'}
	<div class="horizontal-timeline">
		<div
			class="horizontal-years"
			style:grid-template-columns={'repeat(' + weekCount + ', var(--cell))'}
		>
			{#each months as entry (entry.date)}
				<div class="horizontal-month-marker" style:grid-column={entry.column}>
					{#if entry.year !== undefined}
						<h2 class:current-year={entry.year === yearOf(today)}>{entry.year}</h2>
					{/if}
					{#if entry.label}<time datetime={entry.date.slice(0, 7)}>{entry.label}</time>{/if}
				</div>
			{/each}
		</div>
		<div class="weekday-labels" aria-hidden="true">
			{#each weekdays as weekday}<span>{weekday}</span>{/each}
		</div>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Day buttons already handle keyboard selection.) -->
		<div
			class="horizontal-days"
			role="group"
			aria-label="Days aligned by weekday"
			style:grid-template-columns={'repeat(' + weekCount + ', var(--cell))'}
			onclick={selectGap}
			onpointermove={hoverGrid}
			onpointerleave={() => onhoverday()}
		>
			{#each Array(padding) as _, index (index)}<span aria-hidden="true"></span>{/each}
			{#each days as day (day.key)}
				<DaySquare
					{day}
					{today}
					{selected}
					emoji={emojis[day.key] ?? ''}
					eraColors={eraColors?.[day.key]}
					inRange={markRange && day.key >= markRange[0] && day.key <= markRange[1]}
					{onSelect}
					{onNavigate}
					horizontalStep={7}
					verticalStep={1}
				/>
			{/each}
		</div>
		{#if hours}
			<WeeklyHours
				data={hours}
				{today}
				{hoveredWeekIndex}
				onweekhover={(week) => (chartWeek = week)}
			/>
		{/if}
	</div>
{:else}
	<div class="vertical-timeline">
		<div class="vertical-years">
			{#each years as entry (entry.year)}
				<h2
					class:current-year={entry.year === yearOf(today)}
					style:top={'calc(' +
						Math.floor(entry.offset / verticalColumns) +
						' * (var(--cell) + var(--gap)))'}
				>
					{entry.year}
				</h2>
			{/each}
		</div>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Day buttons already handle keyboard selection.) -->
		<div
			class="vertical-days"
			bind:this={verticalGrid}
			role="group"
			aria-label="Days in date order"
			onclick={selectGap}
		>
			{#each days as day (day.key)}
				<DaySquare
					{day}
					{today}
					{selected}
					emoji={emojis[day.key] ?? ''}
					{onSelect}
					{onNavigate}
					horizontalStep={1}
					verticalStep={verticalColumns}
				/>
			{/each}
		</div>
	</div>
{/if}
