import {
	gitHubRepositorySchema,
	repositoryKey,
	type GitHubRepository
} from '../../github-activity';
import { screenAppSchema, type ScreenApp } from '../../screen-apps';
import { dayItemRoutes, nonBlankItemId } from './day-items';
import { fail } from './shared';

export const phoneAppRoutes = dayItemRoutes<ScreenApp>({
	collectionPath: '/days/:date/widgets/phone/apps',
	itemPath: '/days/:date/widgets/phone/apps/:id{.+}',
	idField: 'package',
	parseId: nonBlankItemId,
	schema: screenAppSchema,
	label: 'phone app',
	notFoundCode: 'phone_app_not_found',
	read: (data, date) =>
		data.automated[date]?.phone === undefined ? undefined : data.screenApps[date],
	write: (data, date, items) => {
		if (data.automated[date]?.phone === undefined)
			fail(409, 'phone_report_missing', 'Record automated phone duration for this day first.');
		return { ...data, screenApps: { ...data.screenApps, [date]: items } };
	}
});

export const gitHubRepositoryRoutes = dayItemRoutes<GitHubRepository>({
	collectionPath: '/days/:date/github-activity/repositories',
	// Matches both encoded and unencoded owner/name segments.
	itemPath: '/days/:date/github-activity/repositories/:id{.+}',
	idField: 'name',
	parseId: nonBlankItemId,
	normalizeId: repositoryKey,
	schema: gitHubRepositorySchema,
	label: 'GitHub repository',
	notFoundCode: 'github_repository_not_found',
	read: (data, date) => data.githubActivity[date]?.repositories,
	write: (data, date, items) => {
		const activity = data.githubActivity[date];
		if (!activity) fail(409, 'github_report_missing', 'Record GitHub totals for this day first.');
		return {
			...data,
			githubActivity: { ...data.githubActivity, [date]: { ...activity, repositories: items } }
		};
	}
});
