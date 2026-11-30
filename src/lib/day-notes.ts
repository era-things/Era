import * as v from 'valibot';
import type { DateKey } from './calendar';
import { dayRecordSchema } from './validation';

export type DayNotes = Record<DateKey, string>;
export const dayNotesSchema = dayRecordSchema(v.string());
