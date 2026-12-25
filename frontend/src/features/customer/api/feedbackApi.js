import { apiClient } from "@/lib/axios";

export const feedbackApi = {
  getMyFeedbacks: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/feedbacks", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      feedbacks: data.feedbacks ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getByOrderId: async (orderId) => {
    const response = await apiClient.get(`/feedbacks/order/${orderId}`);
    return response.data?.data ?? null;
  },

  create: async (payload) => {
    const response = await apiClient.post("/feedbacks", payload);
    return response.data?.data ?? null;
  },
};
