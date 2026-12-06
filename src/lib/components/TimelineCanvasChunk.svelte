<script lang="ts">
	import type { BackdropColorSettings } from '../backdrop-color';
	import { backdropCellColor } from '../backdrop-color';
	import type { BackdropDays } from '../backdrops';
	import type { DateKey } from '../calendar';
	import { eraIconName, type EraIcon } from '../era-icons';
	import type { Reminder } from '../reminders';
	import {
		CHUNK_BLEED,
		drawGridChunk,
		parseCssColorToRgb,
		substituteThemeVars,
		type ChunkCellEntry,
		type GridChunk,
		type Rgb,
		type TimelineTheme
	} from '../timeline-canvas';
	import type { TimelineLayout } from '../timeline-grid';

	let {
		chunk,
		layout,
		today,
		theme,
		dpr,
		spriteRevision,
		backdropPaths,
		backdropStyles,
		backdropColorSettings,
		backdropDays,
		dayIcons,
		timelineReminders,
		isReminderMarked,
		markStart,
		markEnd,
		onMissingSprite
	}: {
		chunk: GridChunk;
		layout: TimelineLayout;
		today: DateKey;
		theme: TimelineTheme;
		dpr: number;
		spriteRevision: number;
		backdropPaths: readonly { path: Path2D; fill: string }[];
		backdropStyles: ReadonlyMap<string, { name: string; color: string }>;
		backdropColorSettings: BackdropColorSettings;
		backdropDays: BackdropDays;
		dayIcons: Record<DateKey, EraIcon>;
		timelineReminders: readonly Reminder[];
		isReminderMarked: (day: DateKey) => boolean;
		markStart: number | undefined;
		markEnd: number | undefined;
		onMissingSprite: () => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let lastDeps: unknown[] | undefined;

	$effect(() => {
		if (!canvas) return;
		const deps = [
			chunk.key,
			chunk.start,
			chunk.end,
			layout,
			today,
			theme,
			dpr,
			spriteRevision,
			backdropPaths,
			backdropStyles,
			backdropColorSettings,
			backdropDays,
			dayIcons,
			timelineReminders,
			markStart,
			markEnd
		];
		if (
			lastDeps &&
			lastDeps.length === deps.length &&
			deps.every((value, index) => Object.is(value, lastDeps![index]))
		) {
			return;
		}
		lastDeps = deps;

		const entries: ChunkCellEntry[] = [];
		const { pitch } = layout;
		for (let index = chunk.start; index < chunk.end; index++) {
			const day = layout.dayAt(index);
			const pos = layout.cellAt(index);
			const backdropId = backdropDays[day];
			const backdrop = backdropId ? backdropStyles.get(backdropId) : undefined;
			let shadeRgb: Rgb | undefined;
			if (backdrop) {
				const expr = substituteThemeVars(
					backdropCellColor(backdrop.color, day, backdropColorSettings),
					theme
				);
				shadeRgb = parseCssColorToRgb(expr, theme.gridDayRgb);
			}
			const icon = dayIcons[day];
			entries.push({
				index,
				day,
				x: pos.column * pitch,
				y: pos.row * pitch,
				future: day > today,
				isToday: day === today,
				inRange: markStart !== undefined && markEnd !== undefined && index >= markStart && index <= markEnd,
				shadeRgb,
				iconName: icon ? eraIconName(icon) : undefined,
				reminderMarked: isReminderMarked(day)
			});
		}

		const missingSprite = drawGridChunk(
			canvas,
			chunk,
			layout,
			entries,
			backdropPaths,
			theme,
			dpr
		);
		if (missingSprite) onMissingSprite();
	});
</script>

<canvas
	bind:this={canvas}
	class="grid-chunk"
	aria-hidden="true"
	style:width={chunk.width + CHUNK_BLEED * 2 + 'px'}
	style:height={chunk.height + CHUNK_BLEED * 2 + 'px'}
	style:transform={`translate3d(${chunk.originX - CHUNK_BLEED}px, ${chunk.originY - CHUNK_BLEED}px, 0)`}
></canvas>

<style>
	.grid-chunk {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0;
		z-index: 1;
		pointer-events: none;
	}
</style>
