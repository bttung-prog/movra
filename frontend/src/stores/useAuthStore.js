import { create } from "zustand";

import { authApi } from "@/features/auth/api/authApi";
import { configureAuthHandlers } from "@/lib/axios";
import { queryClient } from "@/lib/queryClient";

let initAuthPromise = null;

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitialized: false,
  isInitializing: false,

  setAccessToken: (accessToken) => {
    set({ accessToken });
  },

  setUser: (user) => {
    set({
      user,
      isAuthenticated: Boolean(user && get().accessToken),
    });
  },

  setAuth: ({ user, accessToken }) => {
    set({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isInitialized: true,
      isInitializing: false,
    });
  },

  clearAuth: () => {
    queryClient.clear();
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isInitialized: true,
      isInitializing: false,
    });
  },

  initAuth: async () => {
    if (get().isInitialized) {
      return;
    }

    if (initAuthPromise) {
      return initAuthPromise;
    }

    set({ isInitializing: true });

    initAuthPromise = (async () => {
      try {
        const refreshRes = await authApi.refreshToken();
        const accessToken = refreshRes?.data?.accessToken;

        if (!accessToken) {
          throw new Error("Missing accessToken");
        }

        set({ accessToken });

        const meRes = await authApi.getMe();
        const user = meRes?.data;

        if (!user) {
          throw new Error("Missing user profile");
        }

        set({
          user,
          accessToken,
          isAuthenticated: true,
          isInitialized: true,
          isInitializing: false,
        });
      } catch {
        set({
          user: null,
          accessToken: null,
          isAuthenticated: false,
          isInitialized: true,
          isInitializing: false,
        });
      } finally {
        initAuthPromise = null;
      }
    })();

    return initAuthPromise;
  },

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      get().clearAuth();
    }
  },
}));

configureAuthHandlers({
  getAccessToken: () => useAuthStore.getState().accessToken,
  setAccessToken: (accessToken) =>
    useAuthStore.getState().setAccessToken(accessToken),
  onAuthFailure: () => useAuthStore.getState().clearAuth(),
});
