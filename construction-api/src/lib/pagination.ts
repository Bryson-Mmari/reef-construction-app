export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 50;

// Every list is bounded. Callers ask for a page; the API never returns an
// unbounded table.
export const page = (
  args: { skip?: number | null; take?: number | null } = {}
) => {
  const rawSkip = Number(args.skip ?? 0);
  const rawTake = Number(args.take ?? DEFAULT_PAGE_SIZE);
  const skip = Number.isFinite(rawSkip) ? Math.max(0, Math.trunc(rawSkip)) : 0;
  const take = Number.isFinite(rawTake)
    ? Math.min(Math.max(1, Math.trunc(rawTake)), MAX_PAGE_SIZE)
    : DEFAULT_PAGE_SIZE;
  return { skip, take };
};
