import { apiClient, withIdempotencyKey } from "@/lib/axios";

export const walletApi = {
  getMyTransactions: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get(
      "/wallet-transactions/my-transactions",
      {
        params: cleanParams,
      },
    );
    const data = response.data?.data ?? {};
    return {
      transactions: data.transactions ?? data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getById: async (transactionId) => {
    const response = await apiClient.get(
      `/wallet-transactions/${transactionId}`,
    );
    return response.data?.data ?? null;
  },

  topUp: async (payload, idempotencyKey) => {
    const response = await apiClient.post(
      "/wallet-transactions/top-up",
      payload,
      withIdempotencyKey({}, idempotencyKey),
    );
    return response.data?.data ?? null;
  },
};
