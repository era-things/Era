<script lang="ts">
	import type { Palette } from '../measures';

	let { palette, label }: { palette: Palette; label?: string } = $props();
</script>

<span
	class="palette-strip"
	aria-label={label}
	style:--faint={palette.faint}
	style:--medium={palette.medium}
	style:--bright={palette.bright}
></span>
