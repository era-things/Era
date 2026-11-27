<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto, snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import { APP_VIEWS, appViewForPath, type AppViewId } from '../../lib/app-views';
	import {
		addDays,
		daysInRange,
		isDateKey,
		relativeDay,
		shiftDecadeDate,
		watchEraToday,
		yearOf,
		type DateKey
	} from '../../lib/calendar';
	import { createCalendarSync, type SyncState } from '../../lib/calendar-sync';
	import { normalizeEmoji, type DayEmojis } from '../../lib/day-emojis';
	import { setEraMarks, setEraValue, type Era } from '../../lib/eras';
	import { removeMeasure, type Measure } from '../../lib/measures';
	import { upsertById } from '../../lib/records';
	import { createReminder, reminderOverridesEmoji, setReminderCompleted, type Reminder } from '../../lib/reminders';
	import { readStorage, writeStorage } from '../../lib/storage';
	import {
		capturePosition,
		restorePosition,
		scrollDayIntoView,
		zoomViewport
	} from '../../lib/timeline-position';
	import {
		parseSavedView,
		VIEW_STORAGE_KEY,
		type SavedView,
		type ViewMode,
		type ZoomLevel
	} from '../../lib/view-state';
	import { setWidgetSettings, type HourWidget } from '../../lib/widgets';
	import AppToolbar from '../../lib/components/AppToolbar.svelte';
	import DayEditor from '../../lib/components/DayEditor.svelte';
	import type { SidebarTab } from '../../lib/components/EraSidebar.svelte';
	import EraWorkspace from '../../lib/components/EraWorkspace.svelte';
	import LayoutManager from '../../lib/components/LayoutManager.svelte';
	import RemindersManager from '../../lib/components/RemindersManager.svelte';
	import SettingsPanel from '../../lib/components/SettingsPanel.svelte';
	import TimelineGrid from '../../lib/components/TimelineGrid.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let browserToday = $state<DateKey | null>(null);
	let rangeStart = $state<number | null>(null);
	let selection = $state<DateKey | null>(null);
	let restored = $state(false);
	const activeView = $derived(appViewForPath('/' + (page.params.view ?? ''))!);
	let mode = $state<ViewMode>(
		untrack(() => (activeView.section === 'calendar' ? activeView.mode : 'vertical'))
	);
	let zoom = $state<ZoomLevel>(100);
	let syncState = $state<SyncState>({
		data: untrack(() => data.calendar),
		error: '',
		retryable: false,
		remoteRevision: 0
	});
	const sync = createCalendarSync(
		untrack(() => syncState.data),
		(state) => {
			syncState = state;
		}
	);
	const { save, saveData, flush, readExport, previewImport, importBackup } = sync;
	const calendarData = $derived(syncState.data);
	const emojis = $derived(calendarData.emojis),
		reminders = $derived(calendarData.reminders),
		measures = $derived(calendarData.measures);
	const section = $derived(activeView.section);
	const eraId = $derived(page.url.searchParams.get('era'));
	let sidebarTab = $state<SidebarTab>(
		untrack(() => (eraId && !page.url.searchParams.has('day') ? 'eras' : 'day'))
	);
	const routeEra = $derived(
		activeView.id === 'eras' ? calendarData.eras.find(({ id }) => id === eraId) : undefined
	);
	let eraVisibility = $state<Set<string>>();
	let hoveredDay = $state<DateKey>();
	let focusedDay = $state<DateKey>();
	let eraWorkspace = $state<EraWorkspace>();
	let viewport = $state<HTMLDivElement>();
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	const latestEraDay = $derived.by(() => {
		if (!routeEra) return;
		let latest: DateKey | undefined;
		for (const [date, eras] of Object.entries(calendarData.eraDays)) {
			if (eras[routeEra.id] && (latest === undefined || date > latest)) latest = date;
		}
		return latest;
	});
	const cellSize = $derived((24 * zoom) / 100);
	const today = $derived(browserToday ?? data.today);
	const firstYear = $derived(rangeStart ?? yearOf(today) - 5);
	const lastYear = $derived(firstYear + 9);
	const selected = $derived(selection ?? today);
	const reminderEmojis = $derived.by(() => {
		const overrides: DayEmojis = {};
		const enabled = reminders.filter((r) => r.overrideEmoji);
		if (!enabled.length) return overrides;
		for (const { key } of daysInRange(firstYear, lastYear)) {
			if (enabled.some((r) => reminderOverridesEmoji(r, key, today))) overrides[key] = '❗';
		}
		return overrides;
	});
	const displayedEmojis = $derived({ ...emojis, ...reminderEmojis });
	const previewDay = $derived(hoveredDay ?? focusedDay ?? selected);

	function gridDayTarget(target: EventTarget | null) {
		const key = target instanceof Element ? target.closest('.day')?.id.slice(4) : undefined;
		return isDateKey(key) ? key : undefined;
	}

	let views: Partial<Record<ViewMode, SavedView>> = {};
	let positioning = 0;
	let historyRestored = false;

	function rememberView() {
		if (!restored || !viewport || section !== 'calendar') return;
		const position = capturePosition(viewport);
		if (position) views[mode] = { version: 4, mode, zoom, firstYear, selected, position };
	}

	function saveView() {
		rememberView();
		const view = views[mode];
		if (view) writeStorage(VIEW_STORAGE_KEY, JSON.stringify(view));
	}

	function applyView(view: SavedView) {
		rangeStart = view.firstYear;
		selection = view.selected;
		mode = view.mode;
		zoom = view.zoom;
	}

	async function positionView(view?: SavedView) {
		const ticket = ++positioning;
		clearTimeout(saveTimer);
		if (view) applyView(view);
		await tick();
		if (ticket !== positioning || !viewport) return;
		restorePosition(
			viewport,
			view?.position ?? { day: selected, x: -cellSize / 2, y: -cellSize / 2 }
		);
		restored = true;
		saveView();
	}

	snapshot({
		id: 'timeline-v5',
		capture: () => {
			saveView();
			return { views, mode, sidebarTab, visibleEraIds: eraVisibility && [...eraVisibility] };
		},
		restore: (value) => {
			historyRestored = true;
			sidebarTab = value.sidebarTab;
			eraVisibility = value.visibleEraIds && new Set(value.visibleEraIds);
			views = value.views;
			mode = activeView.section === 'calendar' ? activeView.mode : value.mode;
			const view = views[mode];
			if (section === 'calendar') void positionView(view);
			else {
				if (view) applyView(view);
				restored = true;
			}
		},
		reset: activateRoute
	});

	beforeNavigate(({ from, to }) => {
		saveView();
		positioning++;
		clearTimeout(saveTimer);
		if (from?.url.pathname !== '/eras' || to?.url.pathname !== '/eras') restored = false;
	});

	function scheduleSave() {
		rememberView();
		clearTimeout(saveTimer);
		saveTimer = setTimeout(saveView, 120);
	}

	$effect(() => {
		firstYear;
		selected;
		mode;
		zoom;
		if (restored) saveView();
	});

	$effect(() => {
		const element = viewport;
		if (!element) return;
		const observer = new ResizeObserver(() => {
			const view = views[mode];
			if (restored && viewport === element && view) restorePosition(element, view.position);
		});
		observer.observe(element);
		return () => observer.disconnect();
	});

	onMount(() => {
		const stopTodayWatch = watchEraToday(data.timeZone, (next) => (browserToday = next));
		const disconnectSync = sync.connect();
		const saved = parseSavedView(readStorage(VIEW_STORAGE_KEY));
		if (!historyRestored) {
			if (saved) {
				views[saved.mode] = saved;
				applyView(saved);
			}
			activateRoute();
		}
		window.addEventListener('pagehide', saveView);
		return () => {
			saveView();
			disconnectSync();
			stopTodayWatch();
			positioning++;
			clearTimeout(saveTimer);
			window.removeEventListener('pagehide', saveView);
		};
	});

	async function changeRange(direction: number) {
		const element = viewport;
		if (!element) return;
		const top = element.scrollTop;
		const left = element.scrollLeft;
		rangeStart = firstYear + direction * 10;
		selection = shiftDecadeDate(selected, direction);
		await tick();
		if (viewport !== element) return;
		element.scrollTop = top;
		element.scrollLeft = left;
		saveView();
	}

	async function focusDay(key: DateKey, center = false, focus = true) {
		await tick();
		scrollDayIntoView(key, center, focus);
		saveView();
	}

	async function goToToday() {
		if (yearOf(today) < firstYear || yearOf(today) > lastYear) rangeStart = yearOf(today) - 5;
		selectDay(today, true);
		await focusDay(today, true);
	}

	async function navigateDay(key: DateKey, offset: number, focus = true) {
		const next = addDays(key, offset);
		if (!isDateKey(next) || yearOf(next) < firstYear || yearOf(next) > lastYear) return;
		hoveredDay = undefined;
		selectDay(next);
		await focusDay(next, false, focus);
	}

	function selectDay(day: DateKey, openDay = false) {
		selection = day;
		if (mode === 'horizontal') {
			if (openDay) sidebarTab = 'day';
			eraWorkspace?.scrollDayToTop();
		}
	}

	function activateRoute() {
		eraVisibility = undefined;
		eraWorkspace?.cancelMarkRange();
		if (activeView.section !== 'calendar') {
			restored = true;
			return;
		}
		mode = activeView.mode;
		const requestedDay = page.url.searchParams.get('day');
		if (mode === 'horizontal' && eraId && !requestedDay) sidebarTab = 'eras';
		const day = requestedDay ?? latestEraDay;
		if (isDateKey(day)) {
			const year = yearOf(day);
			if (year < firstYear || year > lastYear) rangeStart = Math.max(1, Math.min(9990, year - 5));
			if (requestedDay) {
				selectDay(day, true);
				if (mode === 'horizontal') eraWorkspace?.scrollDayHeaderIntoView();
			} else selection = day;
			void positionView();
			return;
		}
		const view = views[mode];
		void positionView(
			view && view.firstYear === firstYear && view.zoom === zoom ? { ...view, selected } : undefined
		);
	}

	function showView(id: AppViewId) {
		if (activeView.id === id) return;
		const view = APP_VIEWS.find((view) => view.id === id)!;
		return goto(view.path, { reset: false });
	}
	const showLayout = () => showView('layout');
	const showReminders = () => showView('reminders');

	const saveEra = (era: Era) => save('eras', upsertById(calendarData.eras, era));
	const changeEraMarks = (id: string, mark: DateKey[], unmark: DateKey[]) =>
		save('eraDays', setEraMarks(calendarData.eraDays, id, mark, unmark));
	const saveReminder = (reminder: Reminder) => save('reminders', upsertById(reminders, reminder));

	function completeReminder(day: DateKey, id: string, completed: boolean) {
		save(
			'reminders',
			reminders.map((r) => (r.id === id ? setReminderCompleted(r, day, completed) : r))
		);
	}

	function saveMeasure(measure: Measure): boolean {
		const previous = measures.definitions.find((m) => m.id === measure.id);
		if (previous && previous.type !== measure.type) return false;
		return save('measures', {
			...measures,
			definitions: upsertById(measures.definitions, measure)
		});
	}

	async function setZoom(next: ZoomLevel) {
		const element = viewport;
		if (zoom === next || !element) return;
		clearTimeout(saveTimer);
		const kept = await zoomViewport(
			element,
			() => viewport === element,
			async () => {
				zoom = next;
				await tick();
			}
		);
		if (kept) saveView();
	}

	function setEmoji(day: DateKey, value: string) {
		const emoji = normalizeEmoji(value);
		if (emoji === null) return;
		const next = { ...emojis };
		if (emoji) next[day] = emoji;
		else delete next[day];
		save('emojis', next);
	}
</script>

<svelte:head>
	<title>Era</title>
	<meta name="description" content="Personal day timeline." />
</svelte:head>

{#snippet timeline(
	eras?: Era[],
	hourWidgets: HourWidget[] = [],
	markRange?: readonly [DateKey, DateKey],
	onSelect: (day: DateKey, extend?: boolean) => void = selectDay
)}
	<div
		class={['timeline-scroll', mode]}
		style:visibility={restored ? 'visible' : 'hidden'}
		id="timeline-panel"
		role="group"
		aria-label="Timeline grid"
		bind:this={viewport}
		onscroll={scheduleSave}
		onfocusin={(event) => {
			if (mode === 'horizontal') focusedDay = gridDayTarget(event.target);
		}}
		onfocusout={(event) => (focusedDay = gridDayTarget(event.relatedTarget))}
	>
		<TimelineGrid
			{firstYear}
			{lastYear}
			dayLimit={data.timelineDayLimit}
			{today}
			{selected}
			{hoveredDay}
			{mode}
			{cellSize}
			emojis={displayedEmojis}
			{eras}
			eraDays={calendarData.eraDays}
			widgetData={calendarData}
			{hourWidgets}
			{markRange}
			{onSelect}
			onhoverday={(day) => (hoveredDay = day)}
			onNavigate={navigateDay}
		/>
	</div>
{/snippet}

{#snippet dayEditorView(day: DateKey, label: string, navigation = false)}
	<DayEditor
		{day}
		{today}
		{firstYear}
		{lastYear}
		{label}
		{navigation}
		{calendarData}
		remoteRevision={(section === 'today' && day === today) ||
		(section === 'calendar' && day === selected)
			? syncState.remoteRevision
			: 0}
		onNavigate={(key, offset) => navigateDay(key, offset, false)}
		onEmojiChange={(value) => setEmoji(day, value)}
		onManageReminders={showReminders}
		onCompleteReminder={(id, completed) => completeReminder(day, id, completed)}
		onAddReminder={(text) => saveReminder(createReminder(text, day))}
		onEraMark={(id, marked) => changeEraMarks(id, marked ? [day] : [], marked ? [] : [day])}
		onEraValue={(id, kind, value) =>
			save('eraDays', setEraValue(calendarData.eraDays, day, id, kind, value))}
		onManageLayout={showLayout}
		onDataChange={(patch) => saveData({ ...calendarData, ...patch })}
	/>
{/snippet}

<main
	class="app"
	aria-label="Era timeline"
	aria-busy={!restored}
	style:--cell={cellSize + 'px'}
	style:--timeline-color={calendarData.timelineColor}
>
	<AppToolbar
		{activeView}
		{firstYear}
		{lastYear}
		{zoom}
		onRangeChange={changeRange}
		onZoom={setZoom}
		onToday={goToToday}
		onShowView={showView}
	/>
	{#if syncState.error}<p role="alert">
			{syncState.error}
			{#if syncState.retryable}<button onclick={flush}>Retry</button>{:else}<button
					onclick={sync.dismiss}>Dismiss</button
				>{/if}
		</p>{/if}
	{#if section === 'calendar'}
		<div
			class="calendar-content"
			id="calendar-panel"
			role="tabpanel"
			aria-labelledby={'tab-' + (mode === 'horizontal' ? 'eras' : 'vertical')}
		>
			{#if mode === 'vertical'}
				<div class="view-workspace with-day-panel">
					{@render timeline()}
					{@render dayEditorView(selected, 'Selected day', true)}
				</div>
			{:else if activeView.id === 'eras'}
				<EraWorkspace
					bind:this={eraWorkspace}
					bind:eraVisibility
					bind:sidebarTab
					eras={calendarData.eras}
					eraDays={calendarData.eraDays}
					{emojis}
					{displayedEmojis}
					notes={calendarData.notes}
					{today}
					{previewDay}
					{eraId}
					{routeEra}
					onSelectDay={selectDay}
					onSaveEra={saveEra}
					onChangeEraMarks={changeEraMarks}
					{timeline}
				>
					{#snippet dayEditor()}
						{@render dayEditorView(selected, 'Selected day', true)}
					{/snippet}
				</EraWorkspace>
			{/if}
		</div>
	{:else if section === 'today'}
		<div class="today-view" id="today-panel" role="tabpanel" aria-labelledby="tab-today">
			<div class="today-workspace">
				{#each [-1, 0, 1] as offset (offset)}
					{@const day = addDays(today, offset)}
					{@render dayEditorView(day, relativeDay(day, today))}
				{/each}
			</div>
		</div>
	{/if}
	{#if section === 'layout'}
		<LayoutManager
			layout={calendarData.layout}
			measures={measures.definitions}
			onsettings={(id, patch) => save('layout', setWidgetSettings(calendarData.layout, id, patch))}
			onsave={saveMeasure}
			ondelete={(id) => save('measures', removeMeasure(measures, id))}
		/>
	{/if}
	{#if section === 'reminders'}
		<RemindersManager
			{reminders}
			{selected}
			{today}
			onsave={saveReminder}
			ondelete={(id) =>
				save(
					'reminders',
					reminders.filter((r) => r.id !== id)
				)}
		/>
	{/if}
	{#if section === 'settings'}
		<SettingsPanel
			{today}
			{readExport}
			{previewImport}
			{importBackup}
			timelineColor={calendarData.timelineColor}
			onTimelineColor={(color) => save('timelineColor', color)}
		/>
	{/if}
</main>

<style>
	.today-view {
		flex: 1;
		min-height: 0;
		overflow: auto;
	}
	.today-workspace {
		display: grid;
		grid-template-columns: repeat(3, minmax(280px, 1fr));
		min-width: 840px;
		max-width: 1200px;
		min-height: 100%;
		margin-inline: auto;
	}
	.today-workspace > :global(.day-panel) {
		border-top: 2px solid transparent;
	}
	.today-workspace > :global(.day-panel:first-child) {
		border-left: 0;
	}
	.today-workspace > :global(.day-panel:nth-child(2)) {
		border-top-color: var(--accent);
	}
</style>
