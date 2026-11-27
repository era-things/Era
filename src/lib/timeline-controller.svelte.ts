import { tick } from 'svelte';
import type { APP_VIEWS } from './app-views';
import { addDays, isDateKey, shiftDecadeDate, yearOf, type DateKey } from './calendar';
import type { SidebarTab } from './components/EraSidebar.svelte';
import type EraWorkspace from './components/EraWorkspace.svelte';
import { readStorage, writeStorage } from './storage';
import {
	capturePosition,
	restorePosition,
	scrollDayIntoView,
	zoomViewport
} from './timeline-position';
import {
	parseSavedView,
	VIEW_STORAGE_KEY,
	type SavedView,
	type ViewMode,
	type ZoomLevel
} from './view-state';

export type AppView = (typeof APP_VIEWS)[number];

export interface TimelineSnapshot {
	views: Partial<Record<ViewMode, SavedView>>;
	mode: ViewMode;
	sidebarTab: SidebarTab;
	visibleEraIds?: string[];
}

export interface TimelineControllerOptions {
	initialMode: ViewMode;
	initialSidebarTab: SidebarTab;
	getActiveView: () => AppView;
	getEraId: () => string | null;
	getRequestedDay: () => string | null;
	getLatestEraDay: () => DateKey | undefined;
	getToday: () => DateKey;
	prepareView: () => Promise<void> | undefined;
}

export function gridDayTarget(target: EventTarget | null) {
	const key = target instanceof Element ? target.closest('.day')?.id.slice(4) : undefined;
	return isDateKey(key) ? key : undefined;
}

export function createTimelineController({
	initialMode,
	initialSidebarTab,
	getActiveView,
	getEraId,
	getRequestedDay,
	getLatestEraDay,
	getToday,
	prepareView
}: TimelineControllerOptions) {
	let rangeStart = $state<number | null>(null);
	let selection = $state<DateKey | null>(null);
	let restored = $state(false);
	let mode = $state<ViewMode>(initialMode);
	let zoom = $state<ZoomLevel>(100);
	let sidebarTab = $state<SidebarTab>(initialSidebarTab);
	let eraVisibility = $state<Set<string>>();
	let hoveredDay = $state<DateKey>();
	let focusedDay = $state<DateKey>();
	let eraWorkspace = $state<EraWorkspace>();
	let viewport = $state<HTMLDivElement>();
	let positionedViewport = $state<HTMLDivElement>();

	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let views: Partial<Record<ViewMode, SavedView>> = {};
	let positioning = 0;
	let historyRestored = false;

	const cellSize = $derived((24 * zoom) / 100);
	const firstYear = $derived(rangeStart ?? yearOf(getToday()) - 5);
	const lastYear = $derived(firstYear + 9);
	const selected = $derived(selection ?? getToday());
	const previewDay = $derived(hoveredDay ?? focusedDay ?? selected);

	function rememberView() {
		if (!restored || !viewport || getActiveView().section !== 'calendar') return;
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
		restored = false;
		if (view) applyView(view);
		await tick();
		if (ticket !== positioning || !viewport) return;
		const preparation = prepareView();
		if (preparation) await preparation;
		if (ticket !== positioning || !viewport) return;
		restorePosition(
			viewport,
			view?.position ?? { day: selected, x: -cellSize / 2, y: -cellSize / 2 }
		);
		positionedViewport = viewport;
		restored = true;
		saveView();
	}

	function scheduleSave() {
		rememberView();
		clearTimeout(saveTimer);
		saveTimer = setTimeout(saveView, 120);
	}

	function selectDay(day: DateKey, openDay = false) {
		selection = day;
		if (mode === 'horizontal') {
			if (openDay) sidebarTab = 'day';
			eraWorkspace?.scrollDayToTop();
		}
	}

	async function focusDay(key: DateKey, center = false, focus = true) {
		await tick();
		scrollDayIntoView(key, center, focus);
		saveView();
	}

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

	async function goToToday() {
		const today = getToday();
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

	function activateRoute() {
		const activeView = getActiveView();
		const eraId = getEraId();
		const requestedDay = getRequestedDay();
		const latestEraDay = getLatestEraDay();

		eraVisibility = undefined;
		eraWorkspace?.cancelMarkRange();
		if (activeView.section !== 'calendar') {
			restored = true;
			return;
		}
		mode = activeView.mode;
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

	function captureSnapshot(): TimelineSnapshot {
		saveView();
		return { views, mode, sidebarTab, visibleEraIds: eraVisibility && [...eraVisibility] };
	}

	function restoreSnapshot(value: TimelineSnapshot) {
		historyRestored = true;
		sidebarTab = value.sidebarTab;
		eraVisibility = value.visibleEraIds && new Set(value.visibleEraIds);
		views = value.views;
		const active = getActiveView();
		mode = active.section === 'calendar' ? active.mode : value.mode;
		const view = views[mode];
		if (active.section === 'calendar') void positionView(view);
		else {
			if (view) applyView(view);
			restored = true;
		}
	}

	function handleBeforeNavigate({
		from,
		to
	}: {
		from: { url: URL } | null;
		to: { url: URL } | null;
	}) {
		saveView();
		positioning++;
		clearTimeout(saveTimer);
		if (from?.url.pathname !== '/eras' || to?.url.pathname !== '/eras') restored = false;
	}

	function mount() {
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
			positioning++;
			clearTimeout(saveTimer);
			window.removeEventListener('pagehide', saveView);
		};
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

	return {
		get restored() {
			return restored;
		},
		get timelineVisible() {
			return viewport !== undefined && viewport === positionedViewport;
		},
		get mode() {
			return mode;
		},
		get zoom() {
			return zoom;
		},
		get cellSize() {
			return cellSize;
		},
		get firstYear() {
			return firstYear;
		},
		get lastYear() {
			return lastYear;
		},
		get selected() {
			return selected;
		},
		get hoveredDay() {
			return hoveredDay;
		},
		set hoveredDay(value: DateKey | undefined) {
			hoveredDay = value;
		},
		get focusedDay() {
			return focusedDay;
		},
		set focusedDay(value: DateKey | undefined) {
			focusedDay = value;
		},
		get previewDay() {
			return previewDay;
		},
		get sidebarTab() {
			return sidebarTab;
		},
		set sidebarTab(value: SidebarTab) {
			sidebarTab = value;
		},
		get eraVisibility() {
			return eraVisibility;
		},
		set eraVisibility(value: Set<string> | undefined) {
			eraVisibility = value;
		},
		get eraWorkspace() {
			return eraWorkspace;
		},
		set eraWorkspace(value: EraWorkspace | undefined) {
			eraWorkspace = value;
		},
		get viewport() {
			return viewport;
		},
		set viewport(value: HTMLDivElement | undefined) {
			viewport = value;
		},
		mount,
		scheduleSave,
		selectDay,
		changeRange,
		goToToday,
		navigateDay,
		activateRoute,
		setZoom,
		captureSnapshot,
		restoreSnapshot,
		handleBeforeNavigate
	};
}
