import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { APP_VIEWS, type AppViewId } from './app-views';
import { type DateKey } from './calendar';
import type { CalendarSnapshot } from './calendar-view';
import {
	mutateAttachWidget,
	mutateCompleteReminder,
	mutateDayMeasure,
	mutateDeleteMeasure,
	mutateDeleteReminder,
	mutateEmoji,
	mutateEraMarks,
	mutateEraValue,
	mutateNutrition,
	mutateSaveEra,
	mutateSaveMeasure,
	mutateSaveReminder,
	mutateTimelineColor,
	mutateWidgetSettings,
	mutateWidgetValue,
	type MutationResult
} from './calendar-mutations';
import { createCalendarSync, type SyncState } from './calendar-sync';
import type { CalendarData } from './data-export';

const APP_CONTEXT_KEY = Symbol('era-app-state');

export function createAppState(initial: CalendarSnapshot, initialToday: DateKey) {
	// Sync replaces snapshots and reuses unchanged sections between local edits.
	let syncState = $state.raw<SyncState>({
		data: initial.data,
		scope: initial.scope,
		revision: initial.revision,
		eraSummaries: initial.eraSummaries,
		error: '',
		retryable: false,
		remoteRevision: 0
	});
	let today = $state<DateKey>(initialToday);

	const sync = createCalendarSync(initial, (state) => {
		syncState = state;
	});
	function bindMutation<Args extends unknown[]>(
		mutate: (data: CalendarData, ...args: Args) => MutationResult | undefined
	) {
		return (...args: Args) => sync.mutate((data) => mutate(data, ...args));
	}

	function showView(id: AppViewId) {
		const view = APP_VIEWS.find((item) => item.id === id)!;
		return goto(view.path, { reset: false });
	}

	return {
		get data() {
			return syncState.data;
		},
		get scope() {
			return syncState.scope;
		},
		get eraSummaries() {
			return syncState.eraSummaries;
		},
		get revision() {
			return syncState.revision;
		},
		get desiredScope() {
			return sync.desiredScope;
		},
		setScope: sync.setScope,
		get error() {
			return syncState.error;
		},
		get retryable() {
			return syncState.retryable;
		},
		get remoteRevision() {
			return syncState.remoteRevision;
		},
		get today() {
			return today;
		},
		setToday(value: DateKey) {
			today = value;
		},
		connect: sync.connect,
		flush: sync.flush,
		dismiss: sync.dismiss,
		readExport: sync.readExport,
		previewImport: sync.previewImport,
		importBackup: sync.importBackup,
		showView,
		setTimelineColor: bindMutation(mutateTimelineColor),
		saveEra: bindMutation(mutateSaveEra),
		changeEraMarks: bindMutation(mutateEraMarks),
		setEraValue: bindMutation(mutateEraValue),
		setWidgetSettings: bindMutation(mutateWidgetSettings),
		setWidgetValue: bindMutation(mutateWidgetValue),
		editNutrition: bindMutation(mutateNutrition),
		attachWidget: bindMutation(mutateAttachWidget),
		setEmoji: bindMutation(mutateEmoji),
		saveMeasure: bindMutation(mutateSaveMeasure),
		deleteMeasure: bindMutation(mutateDeleteMeasure),
		setDayMeasure: bindMutation(mutateDayMeasure),
		saveReminder: bindMutation(mutateSaveReminder),
		deleteReminder: bindMutation(mutateDeleteReminder),
		completeReminder: bindMutation(mutateCompleteReminder)
	};
}

export type AppState = ReturnType<typeof createAppState>;

export function setAppState(state: AppState) {
	return setContext(APP_CONTEXT_KEY, state);
}

export function getAppState(): AppState {
	return getContext<AppState>(APP_CONTEXT_KEY);
}
