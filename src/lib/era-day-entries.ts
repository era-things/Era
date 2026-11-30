import { eraPalette, type Era, type EraDay, type EraValueKind, type EraValues } from './eras';
import type { MeasureValue } from './measures';
import type { DayMeasure } from './components/DayMeasures.svelte';

export type ChooserOption = { id: string; name: string; color: string; add: () => void };

export function buildEraDayEntries({
	eras,
	eraEntries,
	draftTimers,
	draftNumbers,
	onEraValue,
	onAddTimerDraft,
	onAddNumberDraft,
	onClearNumberDraft
}: {
	eras: Era[];
	eraEntries: Record<string, EraDay>;
	draftTimers: readonly string[];
	draftNumbers: readonly string[];
	onEraValue: <K extends EraValueKind>(id: string, kind: K, value: EraValues[K] | null) => boolean;
	onAddTimerDraft: (id: string) => void;
	onAddNumberDraft: (id: string) => void;
	onClearNumberDraft: (id: string) => void;
}) {
	const timers: Era[] = [];
	const timerChoices: ChooserOption[] = [];
	const measureCards: DayMeasure[] = [];
	const measureChoices: ChooserOption[] = [];

	for (const era of eras) {
		const { id, linkedValue: kind, name, archived } = era;
		const color = eraPalette(era);

		if (kind === 'hours') {
			if (eraEntries[id]?.values?.hours !== undefined || draftTimers.includes(id)) {
				timers.push(era);
			} else if (!archived) {
				timerChoices.push({
					id: 'era-timer-' + id,
					name: name + ' timer',
					color: color.bright,
					add: () => onAddTimerDraft(id)
				});
			}
			continue;
		}

		if (kind !== 'boolean' && kind !== 'number') continue;
		const cardId = 'era-' + kind + '-' + id;
		const value = eraEntries[id]?.values?.[kind];
		if (value !== undefined || (kind === 'number' && draftNumbers.includes(id))) {
			const change = (next: MeasureValue) => {
				if (onEraValue(id, kind, next) && kind === 'number' && draftNumbers.includes(id))
					onClearNumberDraft(id);
			};
			measureCards.push({
				id: cardId,
				name,
				type: kind,
				palette: color.id,
				value: value ?? null,
				onchange: change,
				onremove: () => change(null)
			});
		} else if (!archived) {
			measureChoices.push({
				id: cardId,
				name,
				color: color.bright,
				add: () => {
					if (kind === 'number') onAddNumberDraft(id);
					else onEraValue(id, 'boolean', false);
				}
			});
		}
	}

	return { timers, timerChoices, measureCards, measureChoices };
}
