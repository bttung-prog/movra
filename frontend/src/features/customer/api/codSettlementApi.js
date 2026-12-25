import { apiClient } from "@/lib/axios";

export const codSettlementApi = {
  getMySettlements: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/cod-settlements/my-settlements", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      settlements: data.settlements ?? data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getById: async (settlementId) => {
    const response = await apiClient.get(`/cod-settlements/${settlementId}`);
    return response.data?.data ?? null;
  },
};
