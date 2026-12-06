export interface ParsedRosterRow {
  row: number;
  name: string;
  contact: string | null;
  shareKobo: string | null;
}

export interface RosterRowError {
  row: number;
  field: string;
  message: string;
}

export interface RosterParseResult {
  validRows: ParsedRosterRow[];
  errors: RosterRowError[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{7,15}$/;

function isValidContact(raw: string): boolean {
  const cleaned = raw.replace(/[\s()-]/g, '');
  return EMAIL_RE.test(raw) || PHONE_RE.test(cleaned);
}

function parseMajorAmountToKobo(raw: string): bigint | null {
  const cleaned = raw.replace(/[₦$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const padded = (frac + '00').slice(0, 2);
  const kobo = BigInt(whole) * 100n + BigInt(padded);
  return kobo > 0n ? kobo : null;
}

/**
 * Pure parser for free-text ("Ade 08012345678 5000") and CSV ("Ade,08012345678,5000") rows.
 * Performs zero DB writes.
 */
export function parseRosterLines(
  input: string,
  options?: { requireShare?: boolean; existingContacts?: Set<string> },
): RosterParseResult {
  const lines = input.split(/\r?\n/);
  const validRows: ParsedRosterRow[] = [];
  const errors: RosterRowError[] = [];
  const seenContacts = new Set<string>();
  const existing = options?.existingContacts ?? new Set<string>();

  lines.forEach((rawLine, idx) => {
    const rowNum = idx + 1;
    const line = rawLine.trim();
    if (!line) return;

    // Skip standard CSV header row if present
    if (rowNum === 1 && /^name[\s,;]+/i.test(line)) {
      return;
    }

    const tokens = line.includes(',')
      ? line.split(',').map((t) => t.trim())
      : line.split(/\s+/);

    if (tokens.length === 0 || !tokens[0]) {
      errors.push({ row: rowNum, field: 'name', message: 'Missing member name.' });
      return;
    }

    // Extract optional trailing amount, then optional contact, leaving remaining tokens as full name
    let shareKobo: string | null = null;
    let contact: string | null = null;
    const working = [...tokens];

    const last = working[working.length - 1];
    if (working.length >= 2 && /^[₦$\d,.]+$/.test(last) && !PHONE_RE.test(last.replace(/[\s()-]/g, ''))) {
      const parsedAmount = parseMajorAmountToKobo(last);
      if (parsedAmount === null) {
        errors.push({ row: rowNum, field: 'amount', message: `Invalid share amount "${last}".` });
        return;
      }
      shareKobo = parsedAmount.toString();
      working.pop();
    } else if (working.length >= 2 && last.length <= 6 && /^\d+$/.test(last)) {
      const parsedAmount = parseMajorAmountToKobo(last);
      if (parsedAmount !== null) {
        shareKobo = parsedAmount.toString();
        working.pop();
      }
    }

    if (working.length >= 2) {
      const maybeContact = working[working.length - 1];
      if (isValidContact(maybeContact)) {
        contact = maybeContact.includes('@')
          ? maybeContact.toLowerCase()
          : maybeContact.replace(/[\s()-]/g, '');
        working.pop();
      } else if (line.includes(',') && maybeContact.length > 0) {
        errors.push({
          row: rowNum,
          field: 'contact',
          message: `Invalid email or phone "${maybeContact}".`,
        });
        return;
      }
    }

    const name = working.join(' ').trim();
    if (name.length < 2) {
      errors.push({ row: rowNum, field: 'name', message: 'Name must be at least 2 characters.' });
      return;
    }

    if (options?.requireShare && !shareKobo) {
      errors.push({ row: rowNum, field: 'amount', message: 'Share amount is required for Split members.' });
      return;
    }

    if (contact) {
      if (seenContacts.has(contact)) {
        errors.push({
          row: rowNum,
          field: 'contact',
          message: `Duplicate contact "${contact}" inside import list.`,
        });
        return;
      }
      if (existing.has(contact)) {
        errors.push({
          row: rowNum,
          field: 'contact',
          message: `Member with "${contact}" already exists on this Flow.`,
        });
        return;
      }
      seenContacts.add(contact);
    }

    validRows.push({ row: rowNum, name, contact, shareKobo });
  });

  return { validRows, errors };
}
