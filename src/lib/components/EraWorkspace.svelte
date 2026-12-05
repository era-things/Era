<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getAppState } from '../app-state.svelte';
	import { eraHref } from '../app-views';
	import { asDate, formatDate, shortDateFormat, type DateKey } from '../calendar';
	import { activeSortedEras, type Era } from '../eras';
	import { locationPalette } from '../locations';
	import type { TimelinePeriod } from '../timeline-period';
	import EraIcon from './EraIcon.svelte';
	import EraRangeTools from './EraRangeTools.svelte';
	import EraSidebar, { type SidebarTab } from './EraSidebar.svelte';
	import VisibilityDropdown from './VisibilityDropdown.svelte';

	let {
		horizontal,
		period,
		onperiodchange,
		reminderMarked,
		hoveredDay,
		previewDay,
		eraId,
		routeEra,
		eraVisibility = $bindable<Set<string> | undefined>(undefined),
		sidebarTab = $bindable<SidebarTab>('day'),
		onSelectDay,
		timeline,
		dayEditor
	}: {
		horizontal: boolean;
		period: TimelinePeriod;
		onperiodchange: (period: TimelinePeriod) => void;
		reminderMarked: boolean;
		hoveredDay?: DateKey;
		previewDay: DateKey;
		eraId: string | null;
		routeEra: Era | undefined;
		eraVisibility?: Set<string>;
		sidebarTab?: SidebarTab;
		onSelectDay: (day: DateKey, openDay?: boolean) => void;
		timeline: Snippet<
			[
				eras: Era[],
				markRange: readonly [DateKey, DateKey] | undefined,
				onSelect: (day: DateKey, extend?: boolean) => void,
				onSelectEra: (id: string) => void
			]
		>;
		dayEditor: Snippet;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);
	const locations = $derived(app.data.locations);
	const previewLocation = $derived.by(() => {
		const id = app.data.locationDays[previewDay];
		return id ? locations.find((item) => item.id === id) : undefined;
	});

	let eraTimelineWidth = $state(0);
	let sidebarWidth = $state<number>();
	let sidebar = $state<EraSidebar>();
	let rangeTools = $state<EraRangeTools>();

	const markRange = $derived(rangeTools?.getMarkRange());
	const visibleEras = $derived.by(() => {
		const defaultEras = routeEra ? [routeEra] : eras;
		const visibility = eraVisibility;
		if (!visibility) return defaultEras;
		const filtered = eras.filter(({ id }) => visibility.has(id));
		return filtered.length || visibility.size === 0 ? filtered : defaultEras;
	});
	const visibleEraIds = $derived(new Set(visibleEras.map(({ id }) => id)));
	const nothingSelected = $derived(eraVisibility?.size === 0);
	const selectedEra = $derived(visibleEras.length === 1 ? visibleEras[0] : undefined);
	const filterLabel = $derived(
		nothingSelected
			? 'Nothing'
			: visibleEras.length === eras.length
				? 'All'
				: (selectedEra?.name ?? 'Custom')
	);
	const archivedEras = $derived(eras.filter(({ archived }) => archived));
	const filterGroups = $derived([
		{ options: activeSortedEras(eras) },
		...(archivedEras.length ? [{ label: 'Archived', options: archivedEras }] : [])
	]);

	export function cancelMarkRange() {
		rangeTools?.cancel();
	}

	export function scrollDayToTop() {
		sidebar?.scrollDayToTop();
	}

	export function scrollDayHeaderIntoView() {
		sidebar?.scrollDayHeaderIntoView();
	}

	function pickGridDay(day: DateKey, extend = false) {
		if (rangeTools?.pickDay(day, extend)) return;
		onSelectDay(day);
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

	async function resetEraVisibility() {
		if (eraId !== null) await goto(eraHref(page.url.pathname), { reset: false });
		eraVisibility = undefined;
	}

	function removeEraVisibility(id: string) {
		if (!eraVisibility?.has(id)) return;
		const next = new Set(eraVisibility);
		next.delete(id);
		eraVisibility = next.size ? next : undefined;
	}
</script>

{#snippet toolbar(markButton?: Snippet)}
	<div class="timeline-toolbar">
		{@render markButton?.()}
		{#if horizontal}
			<div class="period-control" role="group" aria-label="Timeline view">
				<button type="button" aria-pressed={period === 'week'} onclick={() => onperiodchange('week')}>Week</button>
				<button type="button" aria-pressed={period === 'day'} onclick={() => onperiodchange('day')}>Day</button>
			</div>
		{/if}
		<div class="era-filter">
			<VisibilityDropdown
				label={filterLabel}
				accessibleLabel="Eras"
				panelLabel="Visible eras"
				groups={filterGroups}
				visibleIds={visibleEraIds}
				onreset={resetEraVisibility}
				onclear={() => (eraVisibility = new Set())}
				clearLabel="Nothing"
				clearSelected={nothingSelected}
				ontoggle={toggleEraVisibility}
				onisolate={isolateEra}
			>
				{#snippet optionMark(era)}<EraIcon icon={era.icon} size={14} />{/snippet}
			</VisibilityDropdown>
		</div>
		<div class="day-preview" role="group" aria-label="Day preview">
			{#if reminderMarked}
				<CircleAlert size={13} color="var(--danger)" aria-label="Reminder" />
			{/if}
			{#if previewLocation}
				<span
					class="preview-loc-swatch"
					style:border-color={locationPalette(previewLocation).bright}
					aria-hidden="true"
				></span>
				<span class="preview-loc-name era-truncate" title={previewLocation.name}
					>{previewLocation.name}</span
				>
			{/if}
			<time datetime={previewDay} title={formatDate(previewDay)}>
				{shortDateFormat.format(asDate(previewDay))}
			</time>
		</div>
	</div>
{/snippet}

<div
	style:--era-sidebar-width={sidebarWidth !== undefined ? sidebarWidth + 'px' : undefined}
	class={['view-workspace', horizontal ? 'with-era-workspace' : 'with-day-panel']}
>
	<div class="era-timeline" bind:clientWidth={eraTimelineWidth}>
		<EraRangeTools bind:this={rangeTools} {visibleEras} {hoveredDay} {toolbar} />
		{@render timeline(visibleEras, markRange, pickGridDay, (id) => void sidebar?.openEra(id))}
	</div>
	<EraSidebar
		bind:this={sidebar}
		bind:sidebarTab
		bind:sidebarWidth
		timelineWidth={eraTimelineWidth}
		resizable={horizontal}
		{eraId}
		unavailable={eraId !== null && !routeEra}
		onShowEra={isolateEra}
		onDeleteEra={removeEraVisibility}
		onPickEraRange={(id) => rangeTools?.startForEra(id)}
		onPickLocationRange={(id) => rangeTools?.startForLocation(id)}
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
	.with-day-panel .era-timeline {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	.timeline-toolbar {
		display: flex;
		align-items: center;
		gap: 8px;
		position: relative;
		z-index: 5;
		margin: 8px var(--era-grid-margin, 12px) 3px;
	}
	.era-filter {
		flex: 1;
		min-width: 0;
	}
	.period-control {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--line);
		border-radius: 4px;
	}
	.period-control button {
		height: 22px;
		padding-inline: 7px;
		border-radius: 2px;
		font-size: 11px;
		color: var(--muted);
	}
	.period-control button:hover,
	.period-control button[aria-pressed='true'] {
		background: var(--hover);
		color: var(--ink);
	}
	.period-control button[aria-pressed='true'] {
		font-weight: 650;
	}
	.day-preview {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		max-width: 45%;
		min-height: 28px;
		font-size: 12px;
		white-space: nowrap;
	}
	.preview-loc-swatch {
		flex: none;
		width: 9px;
		height: 9px;
		border: 1.5px solid;
		border-radius: 3px;
	}
	.preview-loc-name {
		color: var(--muted);
	}
	.with-era-workspace .era-timeline {
		display: grid;
		align-self: start;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	@media (max-width: 640px) {
		.timeline-toolbar {
			gap: 4px;
		}
		.view-workspace.with-era-workspace {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: max-content auto;
		}
	}
	@media (max-width: 375px) {
		.with-day-panel .timeline-toolbar {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
		}
		.with-day-panel .day-preview {
			grid-column: 1 / -1;
			justify-self: end;
		}
	}
</style>
