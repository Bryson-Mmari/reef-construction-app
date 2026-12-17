// Shared browser session helpers. The web session lives in HttpOnly
// cookies, so requests must include credentials and writes must echo the
// readable CSRF cookie in a header.
export const useWebSession = () => {
  const csrf = () => {
    if (typeof document === 'undefined') return '';
    const raw = document.cookie.split('; ').find((c) => c.startsWith('csrf='));
    return raw ? decodeURIComponent(raw.slice(5)) : '';
  };

  const csrfHeaders = (): Record<string, string> =>
    csrf() ? { 'x-csrf-token': csrf() } : {};

  const webFetch: typeof fetch = (input, init) =>
    fetch(input, { ...init, credentials: 'include' });

  return { csrf, csrfHeaders, webFetch };
};
