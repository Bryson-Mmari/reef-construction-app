import { GraphQLClient, ClientError } from 'graphql-request';
import { useAuthStore } from '~/stores/auth';
import { useWebSession } from '~/composables/useWebSession';

let refreshing: Promise<boolean> | null = null;

export const useApi = () => {
  const config = useRuntimeConfig();
  const auth = useAuthStore();
  const { webFetch, csrfHeaders } = useWebSession();
  const endpoint = `${config.public.apiUrl}/graphql`;

  const send = async <T = any>(
    query: string,
    variables: Record<string, unknown> = {},
    opts: { super?: boolean } = {}
  ): Promise<T> => {
    // Both the company and the super admin web sessions are HttpOnly
    // cookies; writes carry the CSRF header.
    const headers: Record<string, string> = { ...csrfHeaders() };
    const client = new GraphQLClient(endpoint, { headers, fetch: webFetch });
    return client.request<T>(query, variables);
  };

  const request = async <T = any>(
    query: string,
    variables: Record<string, unknown> = {},
    opts: { super?: boolean } = {}
  ): Promise<T> => {
    try {
      return await send<T>(query, variables, opts);
    } catch (err) {
      const gqlErr = err as ClientError;
      const code = gqlErr.response?.errors?.[0]?.extensions?.code as string | undefined;

      // An expired access token: refresh once with the refresh cookie, then
      // repeat the request.
      if (code === 'UNAUTHENTICATED' && !opts.super) {
        refreshing ??= auth.refresh().finally(() => {
          refreshing = null;
        });
        const ok = await refreshing;
        if (ok) return send<T>(query, variables, opts);
        await auth.logout(false);
        await navigateTo('/login');
      }
      if (code === 'UNAUTHENTICATED' && opts.super) {
        auth.clearSuper();
        await navigateTo('/super/login');
      }
      if (code === 'MFA_ENROLLMENT_REQUIRED') {
        await navigateTo('/settings/security');
      }
      throw toFriendlyError(err);
    }
  };

  return { request };
};

// Turns API errors into a short message for the screen.
export const toFriendlyError = (err: unknown): Error => {
  const e = err as ClientError;
  const first = e.response?.errors?.[0];
  const code = first?.extensions?.code as string | undefined;
  if (code === 'RATE_LIMITED') {
    return new Error('Too many attempts. Please wait a few minutes and try again.');
  }
  if (first?.message) return new Error(first.message);
  if (err instanceof Error && err.message) return new Error('Could not reach the server. Check your connection.');
  return new Error('Could not reach the server. Check your connection.');
};
