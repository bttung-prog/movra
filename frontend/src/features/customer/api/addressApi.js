import { apiClient } from "@/lib/axios";

export const addressApi = {
  getAll: async () => {
    const response = await apiClient.get("/addresses");
    return response.data?.data ?? [];
  },

  getById: async (addressId) => {
    const response = await apiClient.get(`/addresses/${addressId}`);
    return response.data?.data ?? null;
  },

  create: async (payload) => {
    const response = await apiClient.post("/addresses", payload);
    return response.data?.data ?? null;
  },

  update: async (addressId, payload) => {
    const response = await apiClient.patch(`/addresses/${addressId}`, payload);
    return response.data?.data ?? null;
  },

  setDefault: async (addressId) => {
    const response = await apiClient.patch(`/addresses/${addressId}/default`);
    return response.data?.data ?? null;
  },

  remove: async (addressId) => {
    const response = await apiClient.delete(`/addresses/${addressId}`);
    return response.data;
  },
};
