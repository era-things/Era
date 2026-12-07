import { tick, untrack } from 'svelte';
import { appViewForPath, type APP_VIEWS } from './app-views';
import { addDays, isDateKey, shiftDecadeDate, yearOf, type DateKey } from './calendar';
import { decadeStart } from './calendar-view';
import type { SidebarTab } from './components/EraSidebar.svelte';
import type EraWorkspace from './components/EraWorkspace.svelte';
import type TimelineGrid from './components/TimelineGrid.svelte';
import { readStorage, writeStorage } from './storage';
import { TIMELINE_CELL_SIZE, TIMELINE_GUTTER } from './timeline-grid';
import type { TimelinePeriod } from './timeline-period';
import {
	capturePosition,
	restorePosition,
	scrollDayIntoView,
	timelineOffset,
	type ScrollPlacement
} from './timeline-position';
import { reducedMotion } from './widget-motion';
import {
	parseSavedView,
	VIEW_STORAGE_KEY,
	type SavedView,
	type TimelinePosition,
	type ViewMode,
	type ZoomLevel
} from './view-state';

export type AppView = (typeof APP_VIEWS)[number];

const ERA_PERIOD_STORAGE_KEY = 'era:timeline-period';

export interface TimelineSnapshot {
	views: Partial<Record<ViewMode, SavedView>>;
	mode: ViewMode;
	sidebarTab: SidebarTab;
}

export interface TimelineControllerOptions {
	initialMode: ViewMode;
	initialSidebarTab: SidebarTab;
	getActiveView: () => AppView;
	getEraId: () => string | null;
	getRequestedDay: () => string | null;
	getLatestEraDay: () => DateKey | undefined;
	getToday: () => DateKey;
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
	getToday
}: TimelineControllerOptions) {
	let rangeStart = $state<number | null>(null);
	let selection = $state<DateKey | null>(null);
	let restored = $state(false);
	let mode = $state<ViewMode>(initialMode);
	let period = $state<TimelinePeriod>('week');
	let zoom = $state<ZoomLevel>(100);
	let sidebarTab = $state<SidebarTab>(initialSidebarTab);
	let hoveredDay = $state<DateKey>();
	let focusedDay = $state<DateKey>();
	let eraWorkspace = $state<EraWorkspace>();
	let viewport = $state<HTMLDivElement>();
	let grid = $state<TimelineGrid>();
	let positionedViewport = $state<HTMLDivElement>();
	let lastGridWidth = $state(0);
	let scrolling = $state(false);

	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let scrollFrame: number | undefined;
	let scrollOrigin: { viewport: HTMLElement; grid: HTMLElement; x: number; y: number } | undefined;
	let views: Partial<Record<ViewMode, SavedView>> = {};
	let positioning = 0;
	let historyRestored = false;

	const cellSize = $derived((TIMELINE_CELL_SIZE * zoom) / 100);
	const firstYear = $derived(rangeStart ?? decadeStart(getToday()));
	const lastYear = $derived(firstYear + 9);
	const selected = $derived(selection ?? getToday());
	const previewDay = $derived(hoveredDay ?? focusedDay ?? selected);

	function rememberView(offset?: { x: number; y: number }) {
		if (!restored || !viewport || getActiveView().section !== 'calendar') return;
		const geometry = grid?.geometry();
		const position = geometry && capturePosition(viewport, geometry, offset);
		if (position) views[mode] = { version: 4, mode, zoom, firstYear, selected, position };
	}

	function saveView() {
		rememberView();
		const view = views[mode];
		if (view) writeStorage(VIEW_STORAGE_KEY, JSON.stringify(view));
	}

	function settleScroll() {
		scrolling = false;
		saveView();
	}

	function applyView(view: SavedView) {
		rangeStart = view.firstYear;
		selection = view.selected;
		mode = view.mode;
		zoom = view.zoom;
	}

	function clearScrollWork() {
		clearTimeout(saveTimer);
		if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
		scrollFrame = undefined;
		scrollOrigin = undefined;
		scrolling = false;
	}

	async function positionView(view?: SavedView, position: TimelinePosition | undefined = view?.position) {
		const ticket = ++positioning;
		clearScrollWork();
		restored = false;
		if (view) applyView(view);
		await tick();
		if (ticket !== positioning || !viewport || !grid) return;
		if (grid.measure()) {
			lastGridWidth = grid.measuredWidth();
			await tick();
			if (ticket !== positioning || !viewport || !grid) return;
		} else {
			const width = grid.measuredWidth();
			if (width) lastGridWidth = width;
		}
		const geometry = grid.geometry();
		if (!geometry) return;
		restorePosition(viewport, geometry, position ?? { day: selected, x: -cellSize / 2, y: -cellSize / 2 });
		grid.updateWindow(viewport);
		positionedViewport = viewport;
		restored = true;
		saveView();
	}

	async function setPeriod(next: TimelinePeriod) {
		if (mode !== 'horizontal' || period === next) return;
		const element = viewport;
		const geometry = grid?.geometry();
		if (!element || !geometry) return;
		const offset = timelineOffset(element, geometry.grid);
		const position = capturePosition(element, geometry, offset);
		const { layout } = geometry;
		if (position && selected >= layout.first && selected <= layout.last) {
			const left = offset.x + layout.cellAt(layout.indexOf(selected)).column * layout.pitch;
			if (left + layout.cell > TIMELINE_GUTTER && left < element.clientWidth) {
				position.day = selected;
				position.x = left - element.clientWidth / 2;
			}
		}
		period = next;
		hoveredDay = undefined;
		writeStorage(ERA_PERIOD_STORAGE_KEY, next);
		await positionView(undefined, position ?? undefined);
	}

	function currentScrollOffset(element: HTMLElement, gridElement: HTMLElement) {
		const x = element.scrollLeft;
		const y = element.scrollTop;
		if (scrollOrigin?.viewport !== element || scrollOrigin.grid !== gridElement) {
			const offset = timelineOffset(element, gridElement);
			scrollOrigin = { viewport: element, grid: gridElement, x: offset.x + x, y: offset.y + y };
		}
		return { x: scrollOrigin.x - x, y: scrollOrigin.y - y };
	}

	function updateScrollWindow() {
		const element = viewport;
		const geometry = grid?.geometry();
		if (!element || !geometry) return;
		const offset = currentScrollOffset(element, geometry.grid);
		grid?.updateWindow(element, offset, restored && positionedViewport === element);
	}

	function scheduleSave() {
		scrolling = true;
		scrollFrame ??= requestAnimationFrame(() => {
			scrollFrame = undefined;
			updateScrollWindow();
		});
		clearTimeout(saveTimer);
		saveTimer = setTimeout(settleScroll, 120);
	}

	function jumpScroll() {
		scrolling = true;
		if (scrollFrame !== undefined) {
			cancelAnimationFrame(scrollFrame);
			scrollFrame = undefined;
		}
		updateScrollWindow();
		clearTimeout(saveTimer);
		saveTimer = setTimeout(settleScroll, 120);
	}

	function selectDay(day: DateKey, openDay = false) {
		selection = day;
		if (openDay) sidebarTab = 'day';
		eraWorkspace?.scrollDayToTop();
	}

	async function selectHistoryDay(day: DateKey) {
		const changedDecade = yearOf(day) < firstYear || yearOf(day) > lastYear;
		if (changedDecade) rangeStart = decadeStart(day);
		selectDay(day);
		await focusDay(day, 'edge', false, !changedDecade && !reducedMotion());
	}

	async function focusDay(
		key: DateKey,
		placement: ScrollPlacement = 'nearest',
		focus = true,
		smooth = false
	) {
		const element = viewport;
		await tick();
		if (!element || viewport !== element || !grid) return;
		const geometry = grid.geometry();
		if (!geometry) return;
		scrollDayIntoView(element, geometry, key, placement, smooth, getToday());
		grid.updateWindow(element);
		if (focus) {
			await tick();
			element.querySelector<HTMLElement>('#day-' + key)?.focus({ preventScroll: true });
		}
		if (!smooth) saveView();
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
		grid?.updateWindow(element);
		saveView();
	}

	async function goToToday() {
		const today = getToday();
		if (yearOf(today) < firstYear || yearOf(today) > lastYear) rangeStart = decadeStart(today);
		selectDay(today, true);
		await focusDay(today, 'center');
	}

	async function navigateDay(key: DateKey, offset: number, focus = true) {
		const next = addDays(key, offset);
		if (!isDateKey(next) || yearOf(next) < firstYear || yearOf(next) > lastYear) return;
		hoveredDay = undefined;
		selectDay(next);
		await focusDay(next, 'nearest', focus);
	}

	function activateRoute() {
		const activeView = getActiveView();
		const eraId = getEraId();
		const requestedDay = getRequestedDay();
		const latestEraDay = getLatestEraDay();

		eraWorkspace?.cancelMarkRange();
		if (activeView.section !== 'calendar') {
			restored = true;
			return;
		}
		mode = activeView.mode;
		if (eraId && !requestedDay) sidebarTab = 'eras';
		const day = requestedDay ?? latestEraDay;
		if (isDateKey(day)) {
			const year = yearOf(day);
			if (year < firstYear || year > lastYear) rangeStart = decadeStart(day);
			if (requestedDay) {
				selectDay(day, true);
				eraWorkspace?.scrollDayHeaderIntoView();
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
		if (zoom === next || !element || !grid) return;
		clearScrollWork();
		const before = grid.geometry();
		const anchor = before && capturePosition(element, before);
		zoom = next;
		await tick();
		if (viewport !== element || !grid) return;
		if (grid.measure()) {
			lastGridWidth = grid.measuredWidth();
			await tick();
			if (viewport !== element || !grid) return;
		} else {
			const width = grid.measuredWidth();
			if (width) lastGridWidth = width;
		}
		const after = grid.geometry();
		if (anchor && after) restorePosition(element, after, anchor);
		grid.updateWindow(element);
		saveView();
	}

	function captureSnapshot(): TimelineSnapshot {
		saveView();
		return { views, mode, sidebarTab };
	}

	function restoreSnapshot(value: TimelineSnapshot) {
		historyRestored = true;
		sidebarTab = value.sidebarTab;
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
		clearScrollWork();
		const path = to?.url.pathname;
		if (!path || from?.url.pathname !== path || appViewForPath(path)?.section !== 'calendar')
			restored = false;
	}

	function mount() {
		period = readStorage(ERA_PERIOD_STORAGE_KEY) === 'day' ? 'day' : 'week';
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
			clearScrollWork();
			window.removeEventListener('pagehide', saveView);
		};
	}

	$effect(() => {
		firstYear;
		selected;
		mode;
		zoom;
		if (restored) untrack(saveView);
	});

	$effect(() => {
		const element = viewport;
		if (!element) return;
		let width = element.clientWidth;
		const observer = new ResizeObserver(async () => {
			const nextWidth = element.clientWidth;
			const widthChanged = width !== nextWidth;
			width = nextWidth;
			// The Gantt chart changes the panel height while scrolling horizontally.
			if (mode === 'horizontal' && !widthChanged) return;
			scrollOrigin = undefined;
			const view = views[mode];
			const ticket = positioning;
			const currentZoom = zoom;
			if (!restored || viewport !== element || !grid) return;
			if (grid.measure()) {
				lastGridWidth = grid.measuredWidth();
				await tick();
			} else {
				const measured = grid.measuredWidth();
				if (measured) lastGridWidth = measured;
			}
			if (ticket !== positioning || viewport !== element || zoom !== currentZoom || !grid) return;
			const geometry = grid.geometry();
			if (geometry && view) restorePosition(element, geometry, view.position);
			grid.updateWindow(element);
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
		get lastGridWidth() {
			return lastGridWidth;
		},
		get scrolling() {
			return scrolling;
		},
		get mode() {
			return mode;
		},
		get period() {
			return period;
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
		get grid() {
			return grid;
		},
		set grid(value: TimelineGrid | undefined) {
			grid = value;
		},
		mount,
		scheduleSave,
		jumpScroll,
		selectDay,
		selectHistoryDay,
		changeRange,
		goToToday,
		navigateDay,
		activateRoute,
		setZoom,
		setPeriod,
		captureSnapshot,
		restoreSnapshot,
		handleBeforeNavigate
	};
}
