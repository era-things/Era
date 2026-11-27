<script lang="ts">
	import type { Measure } from '../measures';
	import type { LayoutState, WidgetId, WidgetSettings } from '../widgets';
	import BuiltInWidgetsSection from './BuiltInWidgetsSection.svelte';
	import CustomMeasuresManager from './CustomMeasuresManager.svelte';

	let {
		measures,
		onsave,
		ondelete,
		layout,
		onsettings
	}: {
		measures: Measure[];
		onsave: (measure: Measure) => boolean;
		ondelete: (id: string) => boolean;
		layout: LayoutState;
		onsettings: (id: WidgetId, patch: Partial<WidgetSettings>) => void;
	} = $props();
</script>

<div class="layout-manager" id="layout-panel" role="tabpanel" aria-labelledby="tab-layout">
	<BuiltInWidgetsSection {layout} {onsettings} />
	<CustomMeasuresManager {measures} {onsave} {ondelete} />
</div>

<style>
	.layout-manager {
		flex: 1;
		overflow: auto;
		padding: 18px 24px 24px;
	}
	@media (max-width: 560px) {
		.layout-manager {
			padding: 16px;
		}
	}
</style>
