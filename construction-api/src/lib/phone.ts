// Phone numbers are typed in many ways: 0712 345 678, +255712345678,
// 255712345678. Store one form and search all common forms.
export const normalizePhone = (raw: string) => {
  const s = raw.trim().replace(/[\s()\-.‑]/g, '');
  if (!s) return s;
  if (s.startsWith('+')) return s;
  if (s.startsWith('00')) return `+${s.slice(2)}`;
  if (s.startsWith('255') && s.length === 12) return `+${s}`;
  if (s.startsWith('0') && s.length === 10) return `+255${s.slice(1)}`;
  return s;
};

// Every form an existing row might have used for the same number.
export const phoneVariants = (raw: string) => {
  const normalized = normalizePhone(raw);
  const out = new Set<string>([raw.trim(), normalized].filter(Boolean));
  if (normalized.startsWith('+255') && normalized.length === 13) {
    out.add(`0${normalized.slice(4)}`); // 0712345678
    out.add(normalized.slice(1)); // 255712345678
  }
  return [...out];
};
