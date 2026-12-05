import * as v from 'valibot';
import index from './lucide-icon-index.json' with { type: 'json' };

export const DEFAULT_ERA_ICON = 'Bookmark';

const iconId = (name: string) =>
	name.replace(/(^|-)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase());

const namesById = new Map(index.icons.map((name) => [iconId(name), name]));
for (const [name, aliases] of Object.entries(index.aliases)) {
	for (const alias of aliases) namesById.set(iconId(alias), name);
}

export const eraIconSchema = v.picklist(
	[...namesById.keys()],
	'Choose a Lucide icon from the picker.'
);
export type EraIcon = v.InferOutput<typeof eraIconSchema>;

export const eraIconName = (id: EraIcon) => namesById.get(id) ?? 'bookmark';
export const eraIconLabel = (name: string) =>
	name
		.split('-')
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ');

export const eraIconCount = index.icons.length;
export const eraIconOptions = index.icons.map((name) => ({
	id: iconId(name),
	name,
	label: eraIconLabel(name)
}));
