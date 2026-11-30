<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { getAppState } from '../app-state.svelte';
	import type { DateKey } from '../calendar';
	import type { Era } from '../eras';
	import EraRangeTools from './EraRangeTools.svelte';
	import EraSidebar, { type SidebarTab } from './EraSidebar.svelte';

	let {
		horizontal,
		displayedEmoji,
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
		displayedEmoji: (day: DateKey) => string;
		previewDay: DateKey;
		eraId: string | null;
		routeEra: Era | undefined;
		eraVisibility?: Set<string>;
		sidebarTab?: SidebarTab;
		onSelectDay: (day: DateKey, openDay?: boolean) => void;
		timeline: Snippet<
			[
				eras: Era[] | undefined,
				markRange: readonly [DateKey, DateKey] | undefined,
				onSelect: (day: DateKey, extend?: boolean) => void
			]
		>;
		dayEditor: Snippet;
	} = $props();

	const app = getAppState();
	const eras = $derived(app.data.eras);

	let eraTimelineWidth = $state(0);
	let sidebarWidth = $state<number>();
	let sidebar = $state<EraSidebar>();
	let rangeTools = $state<EraRangeTools>();

	const markRange = $derived(horizontal ? rangeTools?.getMarkRange() : undefined);
	const visibleEras = $derived(
		eraVisibility ? eras.filter(({ id }) => eraVisibility?.has(id)) : routeEra ? [routeEra] : eras
	);
	const visibleEraIds = $derived(new Set(visibleEras.map(({ id }) => id)));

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
		if (horizontal && rangeTools?.pickDay(day, extend)) return;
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

	function resetEraVisibility() {
		if (eraId === null) eraVisibility = undefined;
		else void goto('/eras', { reset: false });
	}
</script>

<div
	style:--era-sidebar-width={sidebarWidth !== undefined ? sidebarWidth + 'px' : undefined}
	class={['view-workspace', horizontal ? 'with-era-workspace' : 'with-day-panel']}
>
	<div class="era-timeline" bind:clientWidth={eraTimelineWidth}>
		{#if horizontal}
			<EraRangeTools
				bind:this={rangeTools}
				{visibleEras}
				{visibleEraIds}
				{previewDay}
				{displayedEmoji}
				onResetVisibility={resetEraVisibility}
				onToggleVisibility={toggleEraVisibility}
				onIsolateEra={isolateEra}
			/>
		{/if}
		{@render timeline(horizontal ? visibleEras : undefined, markRange, pickGridDay)}
	</div>
	{#if horizontal}
		<EraSidebar
			bind:this={sidebar}
			bind:sidebarTab
			bind:sidebarWidth
			timelineWidth={eraTimelineWidth}
			unavailable={eraId !== null && !routeEra}
			onShowEra={isolateEra}
			{dayEditor}
		/>
	{:else}
		{@render dayEditor()}
	{/if}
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
		display: contents;
	}
	.with-era-workspace .era-timeline {
		display: grid;
		align-self: start;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}
	@media (max-width: 640px) {
		.view-workspace.with-era-workspace {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: max-content auto;
		}
	}
</style>
