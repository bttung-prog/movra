import { apiClient } from "@/lib/axios";

export const pricingApi = {
  calculate: async (payload) => {
    const response = await apiClient.post("/pricing/calculate", payload);
    return response.data?.data ?? null;
  },

  getRates: async (params = {}) => {
    const response = await apiClient.get("/pricing/rates", { params });
    const data = response.data?.data ?? {};
    return {
      rates: data.rates ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getGoodsCategories: async (params = { limit: 100, status: "active" }) => {
    const response = await apiClient.get("/goods-categories", { params });
    const data = response.data?.data ?? {};
    return {
      categories: data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 100,
        total: 0,
        totalPages: 1,
      },
    };
  },
};
