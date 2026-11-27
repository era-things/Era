import * as v from 'valibot';
import type { DateKey } from './calendar';
import { dayRecordSchema } from './validation';

export type DayEmojis = Record<DateKey, string>;
const segments = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** Preserve joined emoji, flags and skin tones; reject text or multiple emoji. */
export function normalizeEmoji(value: string): string | null {
	const emoji = value.trim();
	if (!emoji) return '';
	if ([...segments.segment(emoji)].length !== 1) return null;
	if (
		/\p{Extended_Pictographic}/u.test(emoji) ||
		/^\p{Regional_Indicator}{2}$/u.test(emoji) ||
		/^[0-9#*]\uFE0F?\u20E3$/u.test(emoji)
	)
		return emoji;
	return null;
}

export const emojiSchema = v.pipe(
	v.string('Expected one emoji.'),
	v.check((s) => s !== '' && normalizeEmoji(s) === s, 'Expected one emoji.')
);

export const dayEmojisSchema = dayRecordSchema(emojiSchema);

export function setDayEmoji(emojis: DayEmojis, day: DateKey, emoji: string): DayEmojis {
	if ((emojis[day] ?? '') === emoji) return emojis;
	const next = { ...emojis };
	if (emoji) next[day] = emoji;
	else delete next[day];
	return next;
}
