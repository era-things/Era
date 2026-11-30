<script lang="ts">
	import type { PALETTES } from '../measures';

	let { palette, label }: { palette: (typeof PALETTES)[number]; label?: string } = $props();
</script>

<span
	class="palette-strip"
	aria-label={label}
	style:--faint={palette.faint}
	style:--medium={palette.medium}
	style:--bright={palette.bright}
></span>
