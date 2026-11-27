<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import type { DateKey } from '../calendar';
	import type { DayEmojis } from '../day-emojis';
	import type { DayNotes } from '../day-notes';
	import type { Era, EraDays } from '../eras';
	import { readStorage, writeStorage } from '../storage';
	import { regularHourColor } from '../weekly-hours';
	import { HOUR_WIDGETS, type HourWidget } from '../widgets';
	import EraRangeTools from './EraRangeTools.svelte';
	import EraSidebar, { type SidebarTab } from './EraSidebar.svelte';
	import VisibilityDropdown from './VisibilityDropdown.svelte';

	const hourWidgetsKey = 'era.weekly-hours-widgets';

	let {
		eras,
		eraDays,
		emojis,
		displayedEmojis,
		notes,
		today,
		previewDay,
		eraId,
		routeEra,
		eraVisibility = $bindable<Set<string> | undefined>(undefined),
		sidebarTab = $bindable<SidebarTab>('day'),
		onSelectDay,
		onSaveEra,
		onChangeEraMarks,
		timeline,
		dayEditor
	}: {
		eras: Era[];
		eraDays: EraDays;
		emojis: DayEmojis;
		displayedEmojis: DayEmojis;
		notes: DayNotes;
		today: DateKey;
		previewDay: DateKey;
		eraId: string | null;
		routeEra: Era | undefined;
		eraVisibility?: Set<string>;
		sidebarTab?: SidebarTab;
		onSelectDay: (day: DateKey, openDay?: boolean) => void;
		onSaveEra: (era: Era) => boolean;
		onChangeEraMarks: (id: string, mark: DateKey[], unmark: DateKey[]) => boolean;
		timeline: Snippet<
			[
				eras: Era[],
				hourWidgets: HourWidget[],
				markRange: readonly [DateKey, DateKey] | undefined,
				onSelect: (day: DateKey, extend?: boolean) => void
			]
		>;
		dayEditor: Snippet;
	} = $props();

	let eraTimelineWidth = $state(0);
	let sidebarWidth = $state<number>();
	let sidebar = $state<EraSidebar>();
	let rangeTools = $state<EraRangeTools>();
	let markRange = $state<readonly [DateKey, DateKey]>();
	let visibleHourWidgetIds = $state(new Set<string>());

	const visibleEras = $derived(
		eraVisibility
			? eras.filter(({ id }) => eraVisibility?.has(id))
			: routeEra
				? [routeEra]
				: eras
	);
	const visibleEraIds = $derived(new Set(visibleEras.map(({ id }) => id)));
	const hourWidgets = $derived(HOUR_WIDGETS.filter(({ id }) => visibleHourWidgetIds.has(id)));
	const hourWidgetGroups = [
		{
			options: HOUR_WIDGETS.map(({ id, name, chartPalette }) => ({
				id,
				name,
				color: regularHourColor(chartPalette)
			}))
		}
	];

	onMount(() => {
		const storedHours = readStorage(hourWidgetsKey)?.split(',') ?? [];
		visibleHourWidgetIds = new Set(
			HOUR_WIDGETS.filter(({ id }) => storedHours.includes(id)).map(({ id }) => id)
		);
	});

	export function cancelMarkRange() {
		rangeTools?.cancel();
	}

	export function scrollDayToTop() {
		sidebar?.scrollDayToTop();
	}

	export function scrollDayHeaderIntoView() {
		sidebar?.scrollDayHeaderIntoView();
	}

	function setVisibleHourWidgets(ids: Iterable<string>) {
		visibleHourWidgetIds = new Set(ids);
		writeStorage(hourWidgetsKey, [...visibleHourWidgetIds].join(','));
	}

	function toggleHourWidget(id: string) {
		const next = new Set(visibleHourWidgetIds);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		setVisibleHourWidgets(next);
	}

	function pickGridDay(day: DateKey, extend = false) {
		if (!rangeTools?.pickDay(day, extend)) onSelectDay(day);
	}

	function toggleEraVisibility(id: string) {
		const next = new Set(visibleEraIds);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		eraVisibility = next;
	}

	function isolateEra(id: string) {
		eraVisibility = new Set([id]);
	}

	function resetEraVisibility() {
		if (eraId === null) eraVisibility = undefined;
		else void goto('/eras', { reset: false });
	}
</script>

<div
	style:--era-sidebar-width={sidebarWidth !== undefined ? sidebarWidth + 'px' : undefined}
	class="view-workspace with-era-workspace"
>
	<div class="era-timeline" bind:clientWidth={eraTimelineWidth}>
		<EraRangeTools
			bind:this={rangeTools}
			bind:markRange
			{eras}
			{visibleEras}
			{visibleEraIds}
			{eraDays}
			{previewDay}
			{displayedEmojis}
			{onChangeEraMarks}
			onResetVisibility={resetEraVisibility}
			onToggleVisibility={toggleEraVisibility}
			onIsolateEra={isolateEra}
		/>
		{@render timeline(visibleEras, hourWidgets, markRange, pickGridDay)}
		<div class="era-hours-toolbar">
			<VisibilityDropdown
				label={hourWidgets.length ? `Other hours (${hourWidgets.length})` : 'Other hours'}
				accessibleLabel="Chart time sources"
				panelLabel="Visible time sources"
				groups={hourWidgetGroups}
				visibleIds={visibleHourWidgetIds}
				up
				onreset={() => setVisibleHourWidgets(HOUR_WIDGETS.map(({ id }) => id))}
				onclear={() => setVisibleHourWidgets([])}
				ontoggle={toggleHourWidget}
			/>
		</div>
	</div>
	<EraSidebar
		bind:this={sidebar}
		bind:sidebarTab
		bind:sidebarWidth
		timelineWidth={eraTimelineWidth}
		unavailable={eraId !== null && !routeEra}
		{eras}
		{eraDays}
		{emojis}
		{notes}
		{today}
		{onSaveEra}
		{onChangeEraMarks}
		onShowEra={isolateEra}
		{dayEditor}
	/>
</div>

<style>
	.view-workspace.with-era-workspace {
		--era-grid-margin: clamp(8px, 1vw, 12px);
		grid-template-columns: minmax(0, 1fr) clamp(
				280px,
				var(--era-sidebar-width, 30vw),
				min(620px, 55vw)
			);
		grid-template-rows: minmax(0, 1fr);
		overflow-y: auto;
	}
	.era-timeline {
		display: grid;
		align-self: start;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	.era-hours-toolbar {
		--filter-panel-height: min(320px, calc(var(--cell) * 7 + 62px));
		position: relative;
		z-index: 5;
		justify-self: start;
		margin: 0 var(--era-grid-margin) 8px;
	}
	@media (max-width: 640px) {
		.view-workspace.with-era-workspace {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: max-content auto;
		}
	}
</style>
