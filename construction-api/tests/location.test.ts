import { describe, it, expect } from 'vitest';
import { checkLocation } from '../src/lib/locationCheck.js';
import { distanceMetres } from '../src/lib/geo.js';
import { SITE } from './helpers/factory.js';

const NOW = new Date('2026-12-14T10:00:00Z');

const base = {
  siteLat: SITE.lat,
  siteLng: SITE.lng,
  siteRadiusM: 200,
  lat: SITE.lat,
  lng: SITE.lng,
  accuracyM: 10,
  mockLocation: false,
  capturedAt: NOW,
  receivedAt: NOW,
};

// About 0.001 degrees of latitude is 111 metres
const northBy = (metres: number) => SITE.lat + metres / 111_000;

describe('distance', () => {
  it('is zero for the same point', async () => {
    expect(
      await distanceMetres(SITE.lat, SITE.lng, SITE.lat, SITE.lng)
    ).toBeCloseTo(0, 1);
  });

  it('measures about 111 metres for 0.001 degrees of latitude', async () => {
    const d = await distanceMetres(
      SITE.lat + 0.001,
      SITE.lng,
      SITE.lat,
      SITE.lng
    );
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);
  });

  it('uses longitude first, as PostGIS expects', async () => {
    // If latitude and longitude were swapped, this point would be thousands of km away
    const d = await distanceMetres(
      SITE.lat,
      SITE.lng + 0.001,
      SITE.lat,
      SITE.lng
    );
    expect(d).toBeLessThan(120);
  });
});

describe('location check', () => {
  it('verifies a report taken at the site', async () => {
    const r = await checkLocation(base);
    expect(r.verified).toBe(true);
    expect(r.flags).toEqual([]);
  });

  it('verifies a report 100 metres from the site', async () => {
    const r = await checkLocation({ ...base, lat: northBy(100) });
    expect(r.verified).toBe(true);
  });

  it('flags a report 2 kilometres away as outside the radius', async () => {
    const r = await checkLocation({ ...base, lat: northBy(2000) });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('OUTSIDE_RADIUS');
    expect(r.distanceFromSite).toBeGreaterThan(1900);
  });

  it('gives the worker the benefit of a small GPS accuracy circle', async () => {
    // 250 metres away, but the phone says it is accurate only to 80 metres
    const r = await checkLocation({ ...base, lat: northBy(250), accuracyM: 80 });
    expect(r.flags).not.toContain('OUTSIDE_RADIUS');
  });

  it('does not let a huge accuracy circle excuse a far-away report', async () => {
    const r = await checkLocation({
      ...base,
      lat: northBy(2000),
      accuracyM: 5000,
    });
    expect(r.flags).toContain('OUTSIDE_RADIUS');
    expect(r.flags).toContain('POOR_ACCURACY');
  });

  it('flags a mock location even when the position is exactly right', async () => {
    const r = await checkLocation({ ...base, mockLocation: true });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('MOCK_LOCATION');
  });

  it('flags a report with no position at all', async () => {
    const r = await checkLocation({ ...base, lat: null, lng: null });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('NO_LOCATION');
    expect(r.distanceFromSite).toBeNull();
  });

  it('flags poor GPS accuracy', async () => {
    const r = await checkLocation({ ...base, accuracyM: 300 });
    expect(r.flags).toContain('POOR_ACCURACY');
  });

  it('flags a capture older than 48 hours', async () => {
    const old = new Date(NOW.getTime() - 72 * 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: old });
    expect(r.flags).toContain('OLD_CAPTURE');
  });

  it('accepts a capture that is a few hours old, as after a weak connection', async () => {
    const hours = new Date(NOW.getTime() - 5 * 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: hours });
    expect(r.flags).not.toContain('OLD_CAPTURE');
  });

  it('flags a capture time in the future, which means the phone clock was changed', async () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: future });
    expect(r.flags).toContain('CLOCK_MISMATCH');
  });

  it('can raise several flags at once', async () => {
    const r = await checkLocation({
      ...base,
      lat: northBy(3000),
      mockLocation: true,
      capturedAt: new Date(NOW.getTime() - 100 * 60 * 60 * 1000),
    });
    expect(r.flags).toEqual(
      expect.arrayContaining(['OUTSIDE_RADIUS', 'MOCK_LOCATION', 'OLD_CAPTURE'])
    );
  });
});
