/**
 * Matches of Cricket Cards on this phone: passed round (`match`) and against the computer (`host`). They are played by the
 * code of WWE Cards, with more time to read. No screens in here, so the tests play exactly these.
 */
import { createSolo, READ_MS } from '../wwe/computer/match';
import { createLocalMatch } from '../wwe/local/match';
import { FORMATS } from './local/formats';

export const match = createLocalMatch('cricket', { setId: FORMATS[0].id });
export const host = createSolo('cricket', { readMs: READ_MS });
