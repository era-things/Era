import { readFileSync, writeFileSync } from 'node:fs';

const tags = JSON.parse(
	readFileSync(new URL(import.meta.resolve('lucide-static/tags.json')), 'utf8')
);
const sprite = readFileSync(new URL(import.meta.resolve('lucide-static/sprite.svg')), 'utf8');
const icons = Object.keys(tags).sort();
const names = new Set(icons);
const aliases = {};

// The published sprite references canonical symbols from its alias symbols.
for (const [, alias, name] of sprite.matchAll(
	/<symbol id="([\w-]+)"[^>]*>\s*<use href="#([\w-]+)"\s*\/>\s*<\/symbol>/g
)) {
	if (names.has(name) && !names.has(alias)) (aliases[name] ??= []).push(alias);
}

const target = new URL('../src/lib/lucide-icon-index.json', import.meta.url);
writeFileSync(target, JSON.stringify({ icons, aliases }, null, '\t') + '\n');
