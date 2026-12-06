import type { AppState } from './app-state.svelte';
import { daysBetween, type DateKey } from './calendar';
import { datesToMark, type Era } from './eras';

type RecentAction =
	| { kind: 'era'; id: string; dates: DateKey[]; marked: boolean }
	| {
			kind: 'backdrop';
			dates: DateKey[];
			marked: boolean;
			previous: [DateKey, string | undefined][];
	  };

export function createRangePicker(
	app: AppState,
	{
		getPreferredEra,
		getHoveredDay
	}: {
		getPreferredEra: () => Era | undefined;
		getHoveredDay: () => DateKey | undefined;
	}
) {
	let picking = $state(false);
	let anchor = $state<DateKey>();
	let end = $state<DateKey>();
	let target = $state('');
	let recentMark = $state<RecentAction>();

	const markableEras = $derived(app.data.eras.filter((era) => !era.archived));
	const markableBackdrops = $derived(app.data.backdrops.filter((backdrop) => !backdrop.archived));
	const hasTargets = $derived(markableEras.length > 0 || markableBackdrops.length > 0);
	const previewEnd = $derived(end ?? getHoveredDay());
	const markRange = $derived<readonly [DateKey, DateKey] | undefined>(
		anchor && previewEnd
			? anchor <= previewEnd
				? [anchor, previewEnd]
				: [previewEnd, anchor]
			: anchor
				? [anchor, anchor]
				: undefined
	);
	const rangeDayCount = $derived(
		markRange && previewEnd ? daysBetween(markRange[0], markRange[1]) + 1 : 0
	);

	function defaultTarget() {
		const preferredEra = getPreferredEra();
		const era = preferredEra && !preferredEra.archived ? preferredEra : markableEras[0];
		if (era) return `era:${era.id}`;
		const backdrop = markableBackdrops[0];
		return backdrop ? `backdrop:${backdrop.id}` : '';
	}

	function start(preferredTarget?: string) {
		picking = true;
		anchor = end = undefined;
		if (preferredTarget?.startsWith('era:')) {
			const id = preferredTarget.slice(4);
			if (markableEras.some((era) => era.id === id)) {
				target = preferredTarget;
				return;
			}
		} else if (preferredTarget?.startsWith('backdrop:')) {
			const id = preferredTarget.slice(9);
			if (markableBackdrops.some((backdrop) => backdrop.id === id)) {
				target = preferredTarget;
				return;
			}
		}
		target = defaultTarget();
	}

	function cancel() {
		picking = false;
		anchor = end = undefined;
	}

	function pickDay(day: DateKey, extend = false): boolean {
		if (!(picking || extend) || !hasTargets) return false;
		if (!picking || end) start();
		if (anchor) end = day;
		else anchor = day;
		return true;
	}

	function apply(marked: boolean) {
		if (!markRange || !end || !target) return;
		const allDates = datesToMark(...markRange)!;
		if (target.startsWith('backdrop:')) {
			const id = target.slice(9);
			if (!markableBackdrops.some((backdrop) => backdrop.id === id)) return;
			const nextBackdrop = marked ? id : null;
			const backdropDays = app.data.backdropDays;
			const dates = allDates.filter((day) =>
				marked ? backdropDays[day] !== id : backdropDays[day] === id
			);
			if (dates.length) {
				const previous = dates.map(
					(day) => [day, backdropDays[day]] as [DateKey, string | undefined]
				);
				if (!app.setBackdropDays(nextBackdrop, dates)) return;
				recentMark = { kind: 'backdrop', dates, marked, previous };
			}
			cancel();
			return;
		}
		const id = target.slice(4);
		if (!markableEras.some((era) => era.id === id)) return;
		const eraDays = app.data.eraDays;
		const dates = allDates.filter((day) => Boolean(eraDays[day]?.[id]?.marked) !== marked);
		if (dates.length) {
			if (!app.changeEraMarks(id, marked ? dates : [], marked ? [] : dates)) return;
			recentMark = { kind: 'era', id, dates, marked };
		}
		cancel();
	}

	function undo() {
		if (!recentMark) return;
		if (recentMark.kind === 'era') {
			const { id, dates, marked } = recentMark;
			if (app.changeEraMarks(id, marked ? [] : dates, marked ? dates : []))
				recentMark = undefined;
			return;
		}
		const grouped = new Map<string | null, DateKey[]>();
		for (const [day, prev] of recentMark.previous) {
			const key = prev ?? null;
			const list = grouped.get(key) ?? [];
			list.push(day);
			grouped.set(key, list);
		}
		for (const [id, dates] of grouped) {
			if (!app.setBackdropDays(id, dates)) return;
		}
		recentMark = undefined;
	}

	return {
		get picking() {
			return picking;
		},
		get anchor() {
			return anchor;
		},
		get end() {
			return end;
		},
		get target() {
			return target;
		},
		set target(value: string) {
			target = value;
		},
		get recentMark() {
			return recentMark;
		},
		get markableEras() {
			return markableEras;
		},
		get markableBackdrops() {
			return markableBackdrops;
		},
		get hasTargets() {
			return hasTargets;
		},
		get previewEnd() {
			return previewEnd;
		},
		get markRange() {
			return markRange;
		},
		get rangeDayCount() {
			return rangeDayCount;
		},
		start,
		startForEra: (id: string) => start(`era:${id}`),
		startForBackdrop: (id: string) => start(`backdrop:${id}`),
		cancel,
		pickDay,
		apply,
		undo
	};
}

export type RangePicker = ReturnType<typeof createRangePicker>;
