import * as v from 'valibot';
import { dayRecordSchema, nonNegIntSchema } from './validation';

export const repositoryKey = (name: string) => name.trim().toLowerCase();

function validRepositoryUrl(value: string): boolean {
	if (!/^https?:\/\//i.test(value)) return false;
	try {
		const url = new URL(value);
		return !url.username && !url.password;
	} catch {
		return false;
	}
}

const activityCounts = {
	commits: nonNegIntSchema,
	additions: nonNegIntSchema,
	deletions: nonNegIntSchema
};

export const GITHUB_ACTIVITY_RECORD_KIND = 'github-activity';

export const gitHubRepositorySchema = v.strictObject({
	name: v.pipe(v.string(), v.check((s) => !!s.trim())),
	...activityCounts,
	url: v.exactOptional(v.pipe(v.string(), v.check(validRepositoryUrl)))
});

export const gitHubActivitySchema = v.strictObject({
	...activityCounts,
	repositories: v.exactOptional(
		v.pipe(
			v.array(gitHubRepositorySchema),
			v.check(
				(repos) => new Set(repos.map((repo) => repositoryKey(repo.name))).size === repos.length
			)
		)
	)
});

export const gitHubActivityDaysSchema = dayRecordSchema(gitHubActivitySchema);

export type GitHubRepository = v.InferOutput<typeof gitHubRepositorySchema>;
export type GitHubActivity = v.InferOutput<typeof gitHubActivitySchema>;
