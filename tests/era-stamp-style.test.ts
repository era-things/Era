import { expect, test } from 'bun:test';
import { addDays } from '../src/lib/calendar';
import { DEFAULT_ERA_STAMP_STYLE, eraStampAppearance } from '../src/lib/era-stamp-style';
import { timelineEraStamps } from '../src/lib/timeline-eras';

test('a stamp interval follows calendar days from the first linked day across timeline ranges', () => {
	const earliest = '2020-12-29';
	const era = {
		id: 'weekly',
		name: 'Weekly',
		description: '',
		archived: false,
		linkedValue: 'none' as const,
		stampStyle: { ...DEFAULT_ERA_STAMP_STYLE, intervalDays: 7 }
	};
	const days = {
		'2021-01-03': { weekly: { marked: true as const } },
		'2021-01-05': { weekly: { marked: true as const } },
		'2021-01-12': { weekly: { marked: true as const } }
	};
	const calendar = timelineEraStamps([era], days, {
		weekly: { earliest, latest: '2021-01-12', count: 4, stats: undefined }
	});
	expect(calendar['2021-01-03']).toEqual({ labels: ['Weekly'], stamps: [] });
	expect(calendar['2021-01-05'].stamps).toHaveLength(1);
	expect(calendar['2021-01-12'].stamps).toHaveLength(1);
	const unsynced = timelineEraStamps([era], days, {});
	expect(unsynced['2021-01-03'].stamps).toHaveLength(1);
	expect(unsynced['2021-01-05'].stamps).toHaveLength(0);
});

test('era stamp variation is stable per day and independent for each setting', () => {
	const day = '2026-12-05';
	const style = {
		...DEFAULT_ERA_STAMP_STYLE,
		opacity: 90,
		opacityVariation: 40,
		size: 140,
		sizeVariation: 35,
		rotation: 170,
		rotationVariation: 25
	};
	const samples = Array.from({ length: 10 }, (_, offset) =>
		eraStampAppearance('project', addDays(day, offset), style)
	);
	const first = samples[0];
	expect(eraStampAppearance('project', day, { ...style })).toEqual(first);
	expect(eraStampAppearance('other', day, style)).not.toEqual(first);
	expect(eraStampAppearance('project', day)).toEqual({ opacity: 100, size: 100, rotation: 0 });
	for (const sample of samples) {
		expect(sample.opacity).toBeWithin(50, 100.01);
		expect(sample.size).toBeWithin(105, 150.01);
		expect(sample.rotation).toBeWithin(145, 195.01);
	}
	for (const key of ['opacity', 'size', 'rotation'] as const) {
		expect(new Set(samples.map((sample) => sample[key])).size).toBeGreaterThan(1);
	}
	const adjusted = eraStampAppearance('project', day, {
		...style,
		opacity: 70,
		opacityVariation: 20
	});
	expect(adjusted.size).toBe(first.size);
	expect(adjusted.rotation).toBe(first.rotation);
	expect((adjusted.opacity - 50) / 40).toBeCloseTo((first.opacity - 50) / 50, 3);
});
