import { defineStore } from 'pinia';
import { GraphQLClient } from 'graphql-request';

const LOGIN = `mutation($phone: String!, $password: String!, $device: DeviceInput!) {
  login(phone: $phone, password: $password, device: $device) {
    token
    refreshToken
    user { id companyId firstName lastName role }
  }
}`;

const REFRESH = `mutation($refreshToken: String!, $device: DeviceInput!) {
  refreshSession(refreshToken: $refreshToken, device: $device) {
    token
    refreshToken
    user { id companyId firstName lastName role }
  }
}`;

const LOGOUT = `mutation($refreshToken: String!) { logout(refreshToken: $refreshToken) }`;

export type User = {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  role: string;
};

// A random ID for this browser, made once.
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
    token: null as string | null,
    refreshToken:
      (typeof localStorage !== 'undefined' ? localStorage.getItem('refresh_token') : null) as
        | string
        | null,
    superToken:
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('super_token') : null) as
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
    isSuper: (s) => !!s.superToken,
    role: (s) => s.user?.role ?? null,
    fullName: (s) => [s.user?.firstName, s.user?.lastName].filter(Boolean).join(' '),
    isStaff: (s) =>
      ['OWNER', 'ENGINEER', 'ACCOUNTANT', 'SUPERVISOR'].includes(s.user?.role ?? ''),
    canSeeMoney: (s) => ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(s.user?.role ?? ''),
    canManage: (s) => ['OWNER', 'ENGINEER'].includes(s.user?.role ?? ''),
  },

  actions: {
    client() {
      return new GraphQLClient(`${useRuntimeConfig().public.apiUrl}/graphql`);
    },

    setSession(p: { token: string; refreshToken: string; user: User }) {
      this.token = p.token;
      this.refreshToken = p.refreshToken;
      this.user = p.user;
      localStorage.setItem('refresh_token', p.refreshToken);
    },

    async login(phone: string, password: string) {
      const res: any = await this.client().request(LOGIN, { phone, password, device: device() });
      this.setSession(res.login);
    },

    // Called when the page opens, and when the access token expires.
    async refresh(): Promise<boolean> {
      if (!this.refreshToken) return false;
      try {
        const res: any = await this.client().request(REFRESH, {
          refreshToken: this.refreshToken,
          device: device(),
        });
        this.setSession(res.refreshSession);
        return true;
      } catch {
        this.token = null;
        this.user = null;
        this.refreshToken = null;
        localStorage.removeItem('refresh_token');
        return false;
      }
    },

    async restore() {
      if (!this.user && this.refreshToken) await this.refresh();
      this.ready = true;
    },

    async logout(callApi = true) {
      if (callApi && this.refreshToken) {
        try {
          await this.client().request(LOGOUT, { refreshToken: this.refreshToken });
        } catch {
          // local logout still happens
        }
      }
      this.user = null;
      this.token = null;
      this.refreshToken = null;
      localStorage.removeItem('refresh_token');
    },

    setSuper(token: string, name: string) {
      this.superToken = token;
      this.superName = name;
      sessionStorage.setItem('super_token', token);
      sessionStorage.setItem('super_name', name);
    },

    clearSuper() {
      this.superToken = null;
      this.superName = null;
      sessionStorage.removeItem('super_token');
      sessionStorage.removeItem('super_name');
    },
  },
});
