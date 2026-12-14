import { distanceMetres } from './geo.js';

export type LocationFlag =
  | 'OUTSIDE_RADIUS'
  | 'MOCK_LOCATION'
  | 'POOR_ACCURACY'
  | 'OLD_CAPTURE'
  | 'CLOCK_MISMATCH'
  | 'NO_LOCATION';

const MAX_ACCURACY_M = 100; // GPS worse than this is not trusted
const MAX_CAPTURE_AGE_HOURS = 48; // reports older than this are flagged
const MAX_CLOCK_SKEW_MIN = 10; // capture time in the future

export type CheckInput = {
  siteLat: number;
  siteLng: number;
  siteRadiusM: number;
  lat?: number | null;
  lng?: number | null;
  accuracyM?: number | null;
  mockLocation?: boolean | null;
  capturedAt: Date;
  receivedAt: Date;
};

export const checkLocation = async (i: CheckInput) => {
  const flags: LocationFlag[] = [];
  let distance: number | null = null;

  if (i.lat == null || i.lng == null) {
    flags.push('NO_LOCATION');
  } else {
    distance = await distanceMetres(i.lat, i.lng, i.siteLat, i.siteLng);
    // The phone's accuracy circle counts in the worker's favour, up to a limit
    const allowance = Math.min(i.accuracyM ?? 0, MAX_ACCURACY_M);
    if (distance - allowance > i.siteRadiusM) flags.push('OUTSIDE_RADIUS');
    if ((i.accuracyM ?? 0) > MAX_ACCURACY_M) flags.push('POOR_ACCURACY');
  }

  if (i.mockLocation) flags.push('MOCK_LOCATION');

  const ageHours = (i.receivedAt.getTime() - i.capturedAt.getTime()) / 36e5;
  if (ageHours > MAX_CAPTURE_AGE_HOURS) flags.push('OLD_CAPTURE');

  const futureMin = (i.capturedAt.getTime() - i.receivedAt.getTime()) / 6e4;
  if (futureMin > MAX_CLOCK_SKEW_MIN) flags.push('CLOCK_MISMATCH');

  return {
    distanceFromSite: distance,
    flags,
    verified: flags.length === 0,
  };
};
