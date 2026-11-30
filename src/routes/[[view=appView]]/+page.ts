import { appViewForPath } from '../../lib/app-views';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data, params }) => {
	const section = appViewForPath('/' + (params.view ?? ''))?.section;
	switch (section) {
		case 'layout':
			return {
				...data,
				extra: {
					section,
					Component: (await import('../../lib/components/LayoutSection.svelte')).default
				}
			};
		case 'reminders':
			return {
				...data,
				extra: {
					section,
					Component: (await import('../../lib/components/RemindersManager.svelte')).default
				}
			};
		case 'settings':
			return {
				...data,
				extra: {
					section,
					Component: (await import('../../lib/components/SettingsPanel.svelte')).default
				}
			};
		default:
			return data;
	}
};
