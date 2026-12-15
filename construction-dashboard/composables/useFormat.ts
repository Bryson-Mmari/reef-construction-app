export const useFormat = () => {
  const money = (value: string | number | null | undefined, currency = 'TZS') => {
    if (value === null || value === undefined) return '-';
    const n = Number(value);
    if (Number.isNaN(n)) return '-';
    return `${currency} ${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  };

  const date = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '-';

  const dateTime = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-';

  const words = (s?: string | null) =>
    s ? s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '-';

  const fullName = (u?: { firstName?: string | null; lastName?: string | null; fullName?: string | null } | null) => {
    if (!u) return '';
    if (u.fullName) return u.fullName;
    return [u.firstName, u.lastName].filter(Boolean).join(' ');
  };

  return { money, date, dateTime, words, fullName };
};
