import { create } from "zustand";

import { authApi } from "@/features/auth/api/authApi";
import { configureAuthHandlers } from "@/lib/axios";
import { queryClient } from "@/lib/queryClient";

// In-flight promise used to deduplicate concurrent initAuth() calls (e.g. React StrictMode).
let initAuthPromise = null;

/**
 * Global in-memory authentication store (Zustand).
 *
 * Purpose:
 * - Holds the current user profile, short-lived `accessToken` (in RAM only, never localStorage),
 *   and session lifecycle flags (`isAuthenticated`, `isInitialized`, `isInitializing`).
 * - The long-lived `refreshToken` is managed by the backend via an HTTP-only cookie.
 *
 * How it works:
 * - `create((set, get) => ({ ... }))` returns the `useAuthStore` hook (for React components via
 *   selectors like `useAuthStore((state) => state.user)`) and exposes `.getState()` for non-React modules.
 * - `set(...)` shallow-merges updated fields into the store and re-renders subscribed components.
 * - `get()` returns the latest store object to read state or invoke other actions.
 */
export const useAuthStore = create((set, get) => ({
  // --- Auth state ---
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitialized: false, // Becomes true once the initial session check finishes.
  isInitializing: false,

  // --- State updaters ---
  setAccessToken: (accessToken) => {
    set({ accessToken });
  },

  setUser: (user) => {
    set({
      user,
      isAuthenticated: Boolean(user && get().accessToken),
    });
  },

  // Save a completed login session into RAM.
  setAuth: ({ user, accessToken }) => {
    set({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isInitialized: true,
      isInitializing: false,
    });
  },

  // Reset auth state and wipe React Query cache to prevent leaking previous user data.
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

  // Restore session on app startup: exchange HTTP-only refreshToken cookie for a new accessToken,
  // then fetch the current user profile (/users/me).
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

        // Store accessToken first so the axios interceptor attaches it to getMe().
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
        // No valid session cookie or request failed -> mark as unauthenticated guest.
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

  // Revoke refreshToken cookie on backend and always clear local auth state afterwards.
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
