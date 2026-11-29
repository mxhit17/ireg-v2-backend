import { Transform } from 'class-transformer';

/** Trim a string; '' → null so optional text can be cleared. */
export const TrimToNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === null) return null;
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? null : t;
  });

/** Trim each entry, drop blanks and case-insensitive duplicates. */
export const CleanList = () =>
  Transform(({ value }: { value: unknown }) => {
    if (!Array.isArray(value)) return value;
    const seen = new Set<string>();
    const out: unknown[] = [];
    for (const v of value) {
      if (typeof v !== 'string') {
        out.push(v);
        continue;
      }
      const t = v.trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      out.push(t);
    }
    return out;
  });
