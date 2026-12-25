import { apiClient, withIdempotencyKey } from "@/lib/axios";

export const orderApi = {
  getMyOrders: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/orders/my-orders", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      orders: data.data ?? data.orders ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getById: async (orderId) => {
    const response = await apiClient.get(`/orders/${orderId}`);
    return response.data?.data ?? null;
  },

  getByCode: async (orderCode) => {
    const response = await apiClient.get(
      `/orders/code/${encodeURIComponent(orderCode)}`,
    );
    return response.data?.data ?? null;
  },

  getPublicTracking: async (orderCode) => {
    const response = await apiClient.get(
      `/orders/public/tracking/${encodeURIComponent(orderCode)}`,
    );
    return response.data?.data ?? null;
  },

  getTrackingLogs: async (orderId, params = { page: 1, limit: 50 }) => {
    const response = await apiClient.get(`/orders/${orderId}/tracking-logs`, {
      params,
    });
    const data = response.data?.data ?? {};
    return {
      logs: data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 50,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getFailureReasons: async (orderId, params = { page: 1, limit: 20 }) => {
    const response = await apiClient.get(`/failure-reasons/order/${orderId}`, {
      params,
    });
    const data = response.data?.data ?? {};
    return {
      logs: data.data ?? data.failureReasons ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1,
      },
    };
  },

  create: async (payload, idempotencyKey) => {
    const response = await apiClient.post(
      "/orders",
      payload,
      withIdempotencyKey({}, idempotencyKey),
    );
    return response.data?.data ?? null;
  },

  cancel: async (orderId, payload = {}) => {
    const response = await apiClient.post(`/orders/${orderId}/cancel`, payload);
    return response.data?.data ?? null;
  },
};
