import { expect, test } from 'bun:test';
import tags from 'lucide-static/tags.json' with { type: 'json' };
import { eraIconCount, eraIconName, eraIconOptions } from '../src/lib/era-icons';
import { searchEraIcons } from '../src/lib/era-icon-search';

test('the picker covers every canonical Lucide icon in the installed release', () => {
	expect(eraIconCount).toBeGreaterThan(2000);
	expect(eraIconOptions.map(({ name }) => name)).toEqual(Object.keys(tags).sort());
	expect(eraIconOptions.map(({ id }) => eraIconName(id))).toEqual(
		eraIconOptions.map(({ name }) => name)
	);
	expect(eraIconName('Building2')).toBe('building-complex');
});

test('icon search ranks exact names and aliases and handles tags and typos', () => {
	expect(searchEraIcons('arrow-down')[0].name).toBe('arrow-down');
	expect(searchEraIcons(' HOME ')[0].name).toBe('house');
	expect(searchEraIcons('gym workout')[0].name).toBe('dumbbell');
	expect(searchEraIcons('zodiac capricon')[0].name).toBe('zodiac-capricorn');
	expect(searchEraIcons('zzzz')).toEqual([]);
});
