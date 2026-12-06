import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { APP_VIEWS, type AppViewId } from './app-views';
import { type DateKey } from './calendar';
import type { CalendarSnapshot } from './calendar-view';
import {
	mutateAttachWidget,
	mutateBackdropColorEffect,
	mutateBackdropColorMode,
	mutateBackdropColorPeriod,
	mutateBackdropColorVariation,
	mutateCompleteReminder,
	mutateDayIcon,
	mutateDayMeasure,
	mutateDeleteEra,
	mutateDeleteLocation,
	mutateDeleteMeasure,
	mutateDeleteReminder,
	mutateEraMarks,
	mutateEraValue,
	mutateLocationDays,
	mutateNutrition,
	mutateSaveEra,
	mutateSaveLocation,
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
	const sync = createCalendarSync(initial, (state) => {
		syncState = state;
	});
	let syncState = $state.raw<SyncState>(sync.state);
	let today = $state<DateKey>(initialToday);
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
		get locationSummaries() {
			return syncState.locationSummaries;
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
		setBackdropColorVariation: bindMutation(mutateBackdropColorVariation),
		setBackdropColorMode: bindMutation(mutateBackdropColorMode),
		setBackdropColorPeriod: bindMutation(mutateBackdropColorPeriod),
		setBackdropColorEffect: bindMutation(mutateBackdropColorEffect),
		saveEra: bindMutation(mutateSaveEra),
		deleteEra: bindMutation(mutateDeleteEra),
		changeEraMarks: bindMutation(mutateEraMarks),
		setEraValue: bindMutation(mutateEraValue),
		saveLocation: bindMutation(mutateSaveLocation),
		deleteLocation: bindMutation(mutateDeleteLocation),
		setLocationDays: (locationId: string | null, dates: readonly DateKey[]) =>
			sync.mutate((data) => mutateLocationDays(data, locationId, dates, today)),
		setWidgetSettings: bindMutation(mutateWidgetSettings),
		setWidgetValue: bindMutation(mutateWidgetValue),
		editNutrition: bindMutation(mutateNutrition),
		attachWidget: bindMutation(mutateAttachWidget),
		setDayIcon: bindMutation(mutateDayIcon),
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
