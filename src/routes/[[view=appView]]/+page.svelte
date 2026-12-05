<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import { appViewForPath } from '../../lib/app-views';
	import { createAppState, setAppState } from '../../lib/app-state.svelte';
	import { daysAround, decadeRange, type CalendarScope } from '../../lib/calendar-view';
	import { addDays, relativeDay, watchEraToday, type DateKey } from '../../lib/calendar';
	import { reminderMarksTimeline } from '../../lib/reminders';
	import { createTimelineController, gridDayTarget } from '../../lib/timeline-controller.svelte';
	import { TIMELINE_GAP } from '../../lib/timeline-grid';
	import type { Era } from '../../lib/eras';
	import AppToolbar from '../../lib/components/AppToolbar.svelte';
	import DayPanel from '../../lib/components/DayPanel.svelte';
	import EmojiPickerDialog, { setEmojiPicker } from '../../lib/components/EmojiPickerDialog.svelte';
	import EraWorkspace from '../../lib/components/EraWorkspace.svelte';
	import TimelineGrid from '../../lib/components/TimelineGrid.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const emojiDialogId = $props.id();
	let emojiDialog: EmojiPickerDialog;
	setEmojiPicker({ id: emojiDialogId, open: (value, change) => emojiDialog.open(value, change) });

	const app = createAppState(
		untrack(() => data.initial),
		untrack(() => data.today)
	);
	setAppState(app);

	const activeView = $derived(appViewForPath('/' + (page.params.view ?? ''))!);
	const section = $derived(activeView.section);
	const eraId = $derived(section === 'calendar' ? page.url.searchParams.get('era') : null);
	const routeEra = $derived(app.data.eras.find(({ id }) => id === eraId));
	const latestEraDay = $derived(routeEra && app.eraSummaries[routeEra.id]?.latest);

	const tl = createTimelineController({
		initialMode: untrack(() => (activeView.section === 'calendar' ? activeView.mode : 'vertical')),
		initialSidebarTab: untrack(() => (eraId && !page.url.searchParams.has('day') ? 'eras' : 'day')),
		getActiveView: () => activeView,
		getEraId: () => eraId,
		getRequestedDay: () => page.url.searchParams.get('day'),
		getLatestEraDay: () => latestEraDay,
		getToday: () => app.today
	});

	const timelineReminders = $derived(app.data.reminders.filter((reminder) => reminder.overrideEmoji));
	function hasReminderMarker(day: DateKey) {
		return timelineReminders.some((reminder) => reminderMarksTimeline(reminder, day, app.today));
	}

	$effect(() => {
		if (!tl.restored) return;
		const scope: CalendarScope = { days: [] };
		if (section === 'today') scope.days = daysAround(app.today, 1);
		if (section === 'calendar') {
			const desired = app.desiredScope;
			const [first, last] = decadeRange(tl.firstYear);
			scope.timeline = [first, last];
			scope.days = desired.timeline?.[0] === first && desired.days.includes(tl.selected)
				? desired.days
				: daysAround(tl.selected, 2);
		}
		app.setScope(scope);
	});

	snapshot({
		id: 'timeline-v5',
		capture: tl.captureSnapshot,
		restore: tl.restoreSnapshot,
		reset: tl.activateRoute
	});

	beforeNavigate((navigation) => {
		emojiDialog?.close();
		tl.handleBeforeNavigate(navigation);
	});

	onMount(() => {
		const stopTodayWatch = watchEraToday(data.timeZone, app.setToday);
		const disconnectSync = app.connect();
		const stopTimeline = tl.mount();
		return () => {
			stopTimeline();
			disconnectSync();
			stopTodayWatch();
		};
	});
</script>

<svelte:head>
	<title>Era</title>
	<meta name="description" content="Personal day timeline." />
</svelte:head>

{#snippet timeline(
	eras: Era[],
	markRange: readonly [DateKey, DateKey] | undefined,
	onSelect: (day: DateKey, extend?: boolean) => void,
	onSelectEra: (id: string) => void
)}
	<div
		class={['timeline-scroll', tl.mode]}
		style:visibility={tl.timelineVisible ? 'visible' : 'hidden'}
		id="timeline-panel"
		role="group"
		aria-label="Timeline grid"
		bind:this={tl.viewport}
		onscroll={tl.scheduleSave}
		onfocusin={(event) => (tl.focusedDay = gridDayTarget(event.target))}
		onfocusout={(event) => (tl.focusedDay = gridDayTarget(event.relatedTarget))}
	>
		<TimelineGrid
			bind:this={tl.grid}
			firstYear={tl.firstYear}
			dayLimit={data.timelineDayLimit}
			today={app.today}
			selected={tl.selected}
			focusedDay={tl.focusedDay}
			hoveredDay={tl.hoveredDay}
			mode={tl.mode}
			period={tl.period}
			cellSize={tl.cellSize}
			{hasReminderMarker}
			{eras}
			eraDays={app.data.eraDays}
			eraSummaries={app.eraSummaries}
			locations={app.data.locations}
			locationDays={app.data.locationDays}
			widgetData={app.data}
			{markRange}
			{onSelect}
			{onSelectEra}
			onhoverday={(day) => (tl.hoveredDay = day)}
			onNavigate={tl.navigateDay}
		/>
	</div>
{/snippet}

{#snippet dayPanel(day: DateKey, label: string, navigation = false)}
	<DayPanel
		selected={day}
		firstYear={tl.firstYear}
		lastYear={tl.lastYear}
		{label}
		onNavigate={navigation ? (key, offset) => tl.navigateDay(key, offset, false) : undefined}
		remoteRevision={(section === 'today' && day === app.today) ||
		(section === 'calendar' && day === tl.selected)
			? app.remoteRevision
			: 0}
	/>
{/snippet}

<main
	class="app"
	aria-label="Era timeline"
	aria-busy={!tl.restored}
	style:--cell={tl.cellSize + 'px'}
	style:--gap={TIMELINE_GAP + 'px'}
	style:--timeline-color={app.data.timelineColor}
>
	<AppToolbar
		{activeView}
		firstYear={tl.firstYear}
		lastYear={tl.lastYear}
		zoom={tl.zoom}
		onRangeChange={tl.changeRange}
		onZoom={tl.setZoom}
		onToday={tl.goToToday}
	/>
	{#if app.error}
		<p class="app-error" role="alert">
			<span>{app.error}</span>
			{#if app.retryable}
				<button type="button" class="era-btn" onclick={app.flush}>Retry</button>
			{:else}
				<button type="button" class="era-btn" onclick={app.dismiss}>Dismiss</button>
			{/if}
		</p>
	{/if}
	{#if section === 'calendar'}
		<div
			class="calendar-content"
			id="calendar-panel"
			role="tabpanel"
			aria-labelledby={'tab-' + (tl.mode === 'horizontal' ? 'eras' : 'vertical')}
		>
			<EraWorkspace
				horizontal={tl.mode === 'horizontal'}
				period={tl.period}
				onperiodchange={tl.setPeriod}
				bind:this={tl.eraWorkspace}
				bind:eraVisibility={tl.eraVisibility}
				bind:sidebarTab={tl.sidebarTab}
				reminderMarked={hasReminderMarker(tl.previewDay)}
				hoveredDay={tl.hoveredDay}
				previewDay={tl.previewDay}
				{eraId}
				{routeEra}
				onSelectDay={tl.selectDay}
				{timeline}
			>
				{#snippet dayEditor()}
					{@render dayPanel(tl.selected, 'Selected day', true)}
				{/snippet}
			</EraWorkspace>
		</div>
	{:else}
		<div
			class={['era-page', section === 'today' && 'today-panel']}
			id={activeView.id + '-panel'}
			role="tabpanel"
			aria-labelledby={'tab-' + activeView.id}
		>
			{#if section === 'today'}
				<div class="today-grid">
					{#each [-1, 0, 1] as offset (offset)}
						{@const day = addDays(app.today, offset)}
						{@render dayPanel(day, relativeDay(day, app.today))}
					{/each}
				</div>
			{:else if data.extra?.section === 'reminders'}
				<data.extra.Component selected={tl.selected} />
			{:else if data.extra}
				<data.extra.Component />
			{/if}
		</div>
	{/if}
</main>
<EmojiPickerDialog bind:this={emojiDialog} id={emojiDialogId} />

<style>
	.app-error {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		padding: 6px var(--app-gutter);
		border-bottom: 1px solid var(--line);
		background: #f5e5e8;
		color: var(--danger);
		font-size: 12px;
	}
	.today-panel {
		padding: 0;
	}
	.today-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(280px, 1fr));
		min-width: 840px;
		max-width: 1200px;
		min-height: 100%;
		margin-inline: auto;
	}
	.today-grid > :global(.day-panel) {
		border-top: 2px solid transparent;
	}
	.today-grid > :global(.day-panel:first-child) {
		border-left: 0;
	}
	.today-grid > :global(.day-panel:nth-child(2)) {
		border-top-color: var(--accent);
	}
</style>
