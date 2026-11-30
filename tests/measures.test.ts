import assert from 'node:assert/strict';
import test from 'node:test';
import * as v from 'valibot';
import {
	measuresStateSchema,
	removeMeasure,
	validMeasureValue,
	type MeasuresState
} from '../src/lib/measures.ts';

const state: MeasuresState = {
	definitions: [
		{ id: 'steps', name: 'Steps', type: 'uint', palette: 'blue' },
		{ id: 'read', name: 'Read', type: 'boolean', palette: 'green' }
	],
	days: { '2026-10-30': { steps: 0, read: false }, '2026-10-31': { steps: null } }
};

test('measure persistence distinguishes empty numbers, zero and false', () => {
	assert.equal(v.safeParse(measuresStateSchema, state).success, true);
});

test('unsigned values must be safe non-negative integers', () => {
	for (const value of [-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, '12', true])
		assert.equal(validMeasureValue('uint', value), false);
	for (const value of [null, 0, 20, Number.MAX_SAFE_INTEGER])
		assert.equal(validMeasureValue('uint', value), true);
	assert.equal(validMeasureValue('boolean', 0), false);
	assert.equal(validMeasureValue('boolean', false), true);
});

test('measures schema rejects invalid definitions, bad dates, and mismatched or orphaned day values', () => {
	for (const bad of [
		'{',
		{
			definitions: [...state.definitions, { id: '__proto__', name: 'Bad', type: 'uint', palette: 'green' }],
			days: {}
		},
		{
			definitions: [{ id: 'bad', name: 'Bad', type: 'uint', palette: 'unknown' }],
			days: {}
		},
		{
			definitions: state.definitions,
			days: { '2026-02-30': { steps: 1 } }
		},
		{
			definitions: state.definitions,
			days: { '2026-10-30': { steps: -1 } }
		},
		{
			definitions: state.definitions,
			days: { '2026-10-30': { read: 'false' } }
		},
		{
			definitions: state.definitions,
			days: { '2026-10-30': { missing: 4 } }
		}
	])
		assert.equal(v.safeParse(measuresStateSchema, bad).success, false);
});

test('deleting a definition removes all its day values and empty dates', () => {
	assert.deepEqual(removeMeasure(state, 'steps'), {
		definitions: [state.definitions[1]],
		days: { '2026-10-30': { read: false } }
	});
	assert.equal(state.days['2026-10-30'].steps, 0);
});
