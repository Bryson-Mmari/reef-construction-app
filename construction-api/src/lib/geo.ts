import { prisma } from './prisma.js';

// Distance in metres between two points, using PostGIS geography.
// PostGIS takes longitude first, then latitude.
export const distanceMetres = async (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): Promise<number> => {
  const rows = await prisma.$queryRaw<{ d: number }[]>`
    SELECT ST_Distance(
      ST_SetSRID(ST_MakePoint(${lng1}, ${lat1}), 4326)::geography,
      ST_SetSRID(ST_MakePoint(${lng2}, ${lat2}), 4326)::geography
    ) AS d
  `;
  return Number(rows[0].d);
};
