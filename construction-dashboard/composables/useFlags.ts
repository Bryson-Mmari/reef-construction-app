export const useFlags = () => {
  const explain = (flag: string, distance?: number | null): string => {
    switch (flag) {
      case 'OUTSIDE_RADIUS':
        return distance != null
          ? `Taken ${Math.round(distance)} metres from the site, outside the allowed distance`
          : 'Taken outside the allowed distance from the site';
      case 'MOCK_LOCATION':
        return 'The phone reported a fake or mock location';
      case 'POOR_ACCURACY':
        return 'The GPS signal was weak, so the position is not reliable';
      case 'OLD_CAPTURE':
        return 'The photo was taken more than 48 hours before it was sent';
      case 'CLOCK_MISMATCH':
        return "The phone clock shows a time in the future";
      case 'NO_LOCATION':
        return 'No GPS position was recorded';
      default:
        return flag;
    }
  };

  // How serious each flag is, for ordering and colour.
  const severity = (flag: string): 'high' | 'medium' =>
    ['MOCK_LOCATION', 'OUTSIDE_RADIUS', 'NO_LOCATION', 'CLOCK_MISMATCH'].includes(flag)
      ? 'high'
      : 'medium';

  return { explain, severity };
};
