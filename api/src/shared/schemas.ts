import { t } from 'elysia';

export const StatusSchema = t.Union([t.Literal('present'), t.Literal('late'), t.Literal('absent'), t.Literal('leave')]);
export const DateSchema = t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
/** 24-hour "HH:MM". */
export const TimeSchema = t.String({ pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' });

/** Subject codes are stored without spaces and with Latin letters upper-cased. */
export const normalizeSubjectCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();
