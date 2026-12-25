import { apiClient } from "@/lib/axios";

export const customerApi = {
  getMe: async () => {
    const response = await apiClient.get("/customers/me");
    return response.data?.data ?? null;
  },

  updateMe: async (payload) => {
    const response = await apiClient.patch("/customers/me", payload);
    return response.data?.data ?? null;
  },
};
