import { defineStore } from 'pinia';
import { GraphQLClient } from 'graphql-request';
import { useWebSession } from '~/composables/useWebSession';

const LOGIN = `mutation($phone: String!, $password: String!, $device: DeviceInput!, $mfaCode: String) {
  login(phone: $phone, password: $password, device: $device, mfaCode: $mfaCode) {
    token
    refreshToken
    user { id companyId firstName lastName role }
  }
}`;

const REFRESH = `mutation($refreshToken: String, $device: DeviceInput!) {
  refreshSession(refreshToken: $refreshToken, device: $device) {
    token
    user { id companyId firstName lastName role }
  }
}`;

const LOGOUT = `mutation($refreshToken: String) { logout(refreshToken: $refreshToken) }`;

export type User = {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  role: string;
};

// A random ID for this browser, made once. It is not a secret.
const deviceId = () => {
  if (typeof localStorage === 'undefined') return 'server';
  let id = localStorage.getItem('device_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('device_id', id);
  }
  return id;
};

const device = () => ({ deviceId: deviceId(), deviceName: 'Web dashboard' });

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    superExpiresAt:
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('super_expires') : null) as
        | string
        | null,
    superName:
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('super_name') : null) as
        | string
        | null,
    ready: false,
  }),

  getters: {
    isLoggedIn: (s) => !!s.user,
    isSuper: (s) =>
      !!s.superName &&
      !!s.superExpiresAt &&
      new Date(s.superExpiresAt).getTime() > Date.now(),
    role: (s) => s.user?.role ?? null,
    fullName: (s) => [s.user?.firstName, s.user?.lastName].filter(Boolean).join(' '),
    isStaff: (s) =>
      ['OWNER', 'ENGINEER', 'ACCOUNTANT', 'SUPERVISOR'].includes(s.user?.role ?? ''),
    canSeeMoney: (s) => ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(s.user?.role ?? ''),
    canManage: (s) => ['OWNER', 'ENGINEER'].includes(s.user?.role ?? ''),
  },

  actions: {
    client() {
      const { webFetch, csrfHeaders } = useWebSession();
      return new GraphQLClient(`${useRuntimeConfig().public.apiUrl}/graphql`, {
        fetch: webFetch,
        headers: csrfHeaders(),
      });
    },

    // The tokens are already in HttpOnly cookies; only the person is kept
    // in memory. (Mobile builds of this API keep their own secure storage.)
    setSession(p: { user: User }) {
      this.user = p.user;
    },

    async login(phone: string, password: string, mfaCode?: string) {
      const res: any = await this.client().request(LOGIN, {
        phone,
        password,
        mfaCode: mfaCode ?? null,
        device: device(),
      });
      this.setSession(res.login);
    },

    // Called when the page opens, and when the access token expires.
    async refresh(): Promise<boolean> {
      try {
        const res: any = await this.client().request(REFRESH, {
          refreshToken: null,
          device: device(),
        });
        this.setSession(res.refreshSession);
        return true;
      } catch {
        this.user = null;
        return false;
      }
    },

    async restore() {
      // Remove tokens left by older versions of the dashboard.
      if (typeof localStorage !== 'undefined') localStorage.removeItem('refresh_token');
      if (!this.user) await this.refresh();
      this.ready = true;
    },

    async logout(callApi = true) {
      if (callApi) {
        try {
          await this.client().request(LOGOUT, { refreshToken: null });
        } catch {
          // local logout still happens
        }
      }
      this.user = null;
    },

    setSuper(name: string, expiresAt: string) {
      this.superName = name;
      this.superExpiresAt = expiresAt;
      sessionStorage.setItem('super_name', name);
      sessionStorage.setItem('super_expires', expiresAt);
    },

    clearSuper() {
      this.superName = null;
      this.superExpiresAt = null;
      sessionStorage.removeItem('super_token');
      sessionStorage.removeItem('super_name');
      sessionStorage.removeItem('super_expires');
    },
  },
});
