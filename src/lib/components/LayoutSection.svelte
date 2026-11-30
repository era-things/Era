<script lang="ts">
	import BuiltInWidgetsSection from './BuiltInWidgetsSection.svelte';
	import CustomMeasuresManager from './CustomMeasuresManager.svelte';
</script>

<div
	class="flex-1 overflow-auto px-6 pt-[18px] pb-6 max-[560px]:p-4"
	id="layout-panel"
	role="tabpanel"
	aria-labelledby="tab-layout"
>
	<BuiltInWidgetsSection />
	<CustomMeasuresManager />
</div>
