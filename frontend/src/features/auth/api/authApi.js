import { apiClient } from "@/lib/axios";

export const authApi = {
  login: async (payload) => {
    const { data } = await apiClient.post("/auth/login", payload, {
      withCredentials: true,
      skipAuthRefresh: true,
    });
    return data;
  },

  register: async (payload) => {
    const { data } = await apiClient.post("/auth/register", payload, {
      skipAuthRefresh: true,
    });
    return data;
  },

  verifyRegisterOtp: async (payload) => {
    const { data } = await apiClient.post(
      "/auth/register/verify-otp",
      payload,
      { skipAuthRefresh: true },
    );
    return data;
  },

  forgotPassword: async (payload) => {
    const { data } = await apiClient.post("/auth/forgot-password", payload, {
      skipAuthRefresh: true,
    });
    return data;
  },

  resetPassword: async (payload) => {
    const { data } = await apiClient.post("/auth/reset-password", payload, {
      skipAuthRefresh: true,
    });
    return data;
  },

  changePassword: async (payload) => {
    const { data } = await apiClient.patch("/auth/change-password", payload);
    return data;
  },

  refreshToken: async () => {
    const { data } = await apiClient.post(
      "/auth/refresh-token",
      {},
      {
        withCredentials: true,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  logout: async () => {
    const { data } = await apiClient.post(
      "/auth/logout",
      {},
      {
        withCredentials: true,
        skipAuthRefresh: true,
      },
    );
    return data;
  },

  getMe: async () => {
    const { data } = await apiClient.get("/users/me");
    return data;
  },

  updateMe: async (payload) => {
    const { data } = await apiClient.patch("/users/me", payload);
    return data;
  },
};
