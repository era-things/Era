<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, onNavigate, snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import { appViewForPath } from '../../lib/app-views';
	import { createAppState, setAppState } from '../../lib/app-state.svelte';
	import { daysAround, decadeRange, type CalendarScope } from '../../lib/calendar-view';
	import {
		addDays,
		daysInRange,
		relativeDay,
		watchEraToday,
		type DateKey
	} from '../../lib/calendar';
	import type { DayEmojis } from '../../lib/day-emojis';
	import { reminderOverridesEmoji } from '../../lib/reminders';
	import { readStorage } from '../../lib/storage';
	import { createTimelineController, gridDayTarget } from '../../lib/timeline-controller.svelte';
	import { TIMELINE_GAP } from '../../lib/timeline-grid';
	import type { Era } from '../../lib/eras';
	import { WEEKLY_HOURS_WIDGETS_KEY } from '../../lib/weekly-hours';
	import type { HourWidget } from '../../lib/widgets';
	import AppToolbar from '../../lib/components/AppToolbar.svelte';
	import BuiltInWidgetsSection from '../../lib/components/BuiltInWidgetsSection.svelte';
	import CustomMeasuresManager from '../../lib/components/CustomMeasuresManager.svelte';
	import DayPanel from '../../lib/components/DayPanel.svelte';
	import EmojiPickerDialog, { setEmojiPicker } from '../../lib/components/EmojiPickerDialog.svelte';
	import EraWorkspace from '../../lib/components/EraWorkspace.svelte';
	import RemindersManager from '../../lib/components/RemindersManager.svelte';
	import SettingsPanel from '../../lib/components/SettingsPanel.svelte';
	import TimelineGrid from '../../lib/components/TimelineGrid.svelte';
	import { loadWeeklyHoursChart } from '../../lib/components/WeeklyHours.svelte';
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
	const eraId = $derived(page.url.searchParams.get('era'));
	const routeEra = $derived(
		activeView.id === 'eras' ? app.data.eras.find(({ id }) => id === eraId) : undefined
	);
	const latestEraDay = $derived(routeEra && app.eraSummaries[routeEra.id]?.latest);

	const tl = createTimelineController({
		initialMode: untrack(() => (activeView.section === 'calendar' ? activeView.mode : 'vertical')),
		initialSidebarTab: untrack(() => (eraId && !page.url.searchParams.has('day') ? 'eras' : 'day')),
		getActiveView: () => activeView,
		getEraId: () => eraId,
		getRequestedDay: () => page.url.searchParams.get('day'),
		getLatestEraDay: () => latestEraDay,
		getToday: () => app.today,
		prepareView: () => (activeView.id === 'eras' ? prepareEras() : undefined)
	});

	function prepareEras() {
		if (
			app.data.eras.some(({ linkedValue }) => linkedValue === 'hours') ||
			readStorage(WEEKLY_HOURS_WIDGETS_KEY)
		) {
			return loadWeeklyHoursChart().then(
				() => {},
				() => {}
			);
		}
	}

	const reminders = $derived(app.data.reminders);
	const emojis = $derived(app.data.emojis);
	const emojiOverrides = $derived.by(() => {
		const enabled = reminders.filter((r) => r.overrideEmoji);
		if (!enabled.length) return;
		const overrides: DayEmojis = {};
		for (const { key } of daysInRange(tl.firstYear, tl.lastYear)) {
			if (enabled.some((r) => reminderOverridesEmoji(r, key, app.today))) overrides[key] = '❗';
		}
		return overrides;
	});
	const displayedEmojis = $derived(emojiOverrides ? { ...emojis, ...emojiOverrides } : emojis);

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
	onNavigate(({ to }) => (to?.url.pathname === '/eras' ? prepareEras() : undefined));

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
	eras: Era[] | undefined,
	hourWidgets: HourWidget[],
	markRange: readonly [DateKey, DateKey] | undefined,
	onSelect: (day: DateKey, extend?: boolean) => void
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
			cellSize={tl.cellSize}
			emojis={displayedEmojis}
			{eras}
			eraDays={app.data.eraDays}
			eraSummaries={app.eraSummaries}
			widgetData={app.data}
			{hourWidgets}
			{markRange}
			{onSelect}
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
		<p role="alert">
			{app.error}
			{#if app.retryable}
				<button onclick={app.flush}>Retry</button>
			{:else}
				<button onclick={app.dismiss}>Dismiss</button>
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
				bind:this={tl.eraWorkspace}
				bind:eraVisibility={tl.eraVisibility}
				bind:sidebarTab={tl.sidebarTab}
				{displayedEmojis}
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
	{:else if section === 'today'}
		<div
			class="flex-1 min-h-0 overflow-auto"
			id="today-panel"
			role="tabpanel"
			aria-labelledby="tab-today"
		>
			<div
				class="grid grid-cols-[repeat(3,minmax(280px,1fr))] min-w-[840px] max-w-[1200px] min-h-full mx-auto [&>.day-panel]:border-t-2 [&>.day-panel]:border-t-transparent [&>.day-panel:first-child]:border-l-0 [&>.day-panel:nth-child(2)]:border-t-[var(--accent)]"
			>
				{#each [-1, 0, 1] as offset (offset)}
					{@const day = addDays(app.today, offset)}
					{@render dayPanel(day, relativeDay(day, app.today))}
				{/each}
			</div>
		</div>
	{:else if section === 'layout'}
		<div
			class="flex-1 overflow-auto px-6 pt-[18px] pb-6 max-[560px]:p-4"
			id="layout-panel"
			role="tabpanel"
			aria-labelledby="tab-layout"
		>
			<BuiltInWidgetsSection />
			<CustomMeasuresManager />
		</div>
	{:else if section === 'reminders'}
		<RemindersManager selected={tl.selected} />
	{:else if section === 'settings'}
		<SettingsPanel />
	{/if}
</main>
<EmojiPickerDialog bind:this={emojiDialog} id={emojiDialogId} />
