import { Prisma } from '@prisma/client';

// Prisma returns money as a Decimal. Keep it as a string on the wire so no
// precision is lost, and reject negative or invalid amounts at the edge.
export const toDecimal = (value: string | number) => {
  const d = new Prisma.Decimal(value);
  if (d.isNaN() || d.lt(0)) throw new Error('Invalid amount');
  return d;
};
