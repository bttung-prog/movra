import { apiClient, withIdempotencyKey } from "@/lib/axios";

export const paymentApi = {
  getMyPayments: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/payments/my-payments", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      payments: data.payments ?? data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getById: async (paymentId) => {
    const response = await apiClient.get(`/payments/${paymentId}`);
    return response.data?.data ?? null;
  },

  create: async (payload, idempotencyKey) => {
    const response = await apiClient.post(
      "/payments",
      payload,
      withIdempotencyKey({}, idempotencyKey),
    );
    return response.data?.data ?? null;
  },
};
