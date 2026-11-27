import * as v from 'valibot';
import { dayRecordSchema, wholeRangeSchema } from './validation';

export const screenAppSchema = v.strictObject({
	package: v.pipe(v.string(), v.check((s) => !!s.trim())),
	name: v.string(),
	minutes: wholeRangeSchema(1440),
	lastUsed: v.exactOptional(
		v.pipe(
			v.string(),
			v.check((s) => Number.isFinite(Date.parse(s)))
		)
	)
});

export const screenAppsSchema = v.pipe(
	v.array(screenAppSchema),
	v.check(
		(apps) => new Set(apps.map((app) => app.package)).size === apps.length,
		'Expected a list of distinct apps with usage minutes.'
	)
);

export const screenAppsDaysSchema = dayRecordSchema(screenAppsSchema);

export type ScreenApp = v.InferOutput<typeof screenAppSchema>;
export type ScreenAppShare = ScreenApp & { share: number };

export function screenAppShares(
	apps: readonly ScreenApp[],
	duration: number | null
): ScreenAppShare[] {
	const total = Math.max(duration ?? 0, apps.reduce((sum, app) => sum + app.minutes, 0));
	return [...apps]
		.sort((a, b) => b.minutes - a.minutes)
		.map((app) => ({
			...app,
			name: app.name.trim() || app.package,
			share: total === 0 ? 0 : (app.minutes / total) * 100
		}));
}
