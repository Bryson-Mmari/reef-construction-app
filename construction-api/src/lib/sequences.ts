import { Prisma } from '@prisma/client';

// Atomically takes the next number of a document sequence. The INSERT ...
// ON CONFLICT keeps it safe when two requests post at the same moment.
export const nextNumber = async (
  tx: Prisma.TransactionClient,
  companyId: string,
  key: string,
  year: number,
  prefix: string
) => {
  const rows: any[] = await tx.$queryRaw`
    INSERT INTO "org_sequence"
      ("id", "companyId", "key", "year", "prefix", "padding", "nextNumber")
    VALUES
      (gen_random_uuid()::text, ${companyId}, ${key}, ${year}, ${prefix}, 4, 2)
    ON CONFLICT ("companyId", "key", "year")
    DO UPDATE SET
      "nextNumber" = "org_sequence"."nextNumber" + 1,
      "version" = "org_sequence"."version" + 1
    RETURNING "nextNumber", "prefix", "padding"
  `;
  const row = rows[0];
  return `${row.prefix}${String(row.nextNumber - 1).padStart(row.padding, '0')}`;
};
