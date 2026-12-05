import Fuse from 'fuse.js';
import tags from 'lucide-static/tags.json' with { type: 'json' };
import { eraIconOptions } from './era-icons';
import index from './lucide-icon-index.json' with { type: 'json' };

const officialTags: Record<string, string[]> = tags;
const officialAliases: Record<string, string[]> = index.aliases;

const searchText = (value: string) =>
	value
		.toLowerCase()
		.trim()
		.replace(/[-_\s]+/g, ' ');
const exactNames = new Map(eraIconOptions.map((option) => [searchText(option.name), option]));
const exactAliases = new Map(
	eraIconOptions.flatMap((option) =>
		(officialAliases[option.name] ?? []).map((alias) => [searchText(alias), option] as const)
	)
);

const searchIndex = new Fuse(
	eraIconOptions.map((option) => ({
		...option,
		aliases: officialAliases[option.name] ?? [],
		tags: officialTags[option.name] ?? []
	})),
	{
		keys: [
			{ name: 'label', weight: 5 },
			{ name: 'aliases', weight: 4 },
			{ name: 'tags', weight: 2 }
		],
		threshold: 0.3,
		useTokenSearch: true,
		tokenMatch: 'all',
		ignoreDiacritics: true
	}
);

export function searchEraIcons(query: string) {
	const words = searchText(query).trim();
	if (!words) return eraIconOptions;
	if (words.length === 1) return eraIconOptions.filter(({ name }) => name.startsWith(words));
	const matching = searchIndex.search(words).map(({ item }) => item);
	const exact = exactNames.get(words) ?? exactAliases.get(words);
	return exact ? [exact, ...matching.filter(({ id }) => id !== exact.id)] : matching;
}
