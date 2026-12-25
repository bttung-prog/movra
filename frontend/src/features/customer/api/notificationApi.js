import { apiClient } from "@/lib/axios";

export const notificationApi = {
  getMyNotifications: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/notifications", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      notifications: data.data ?? [],
      unreadCount: Number(data.unreadCount ?? 0),
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  markAsRead: async (notificationId) => {
    const response = await apiClient.patch(
      `/notifications/${notificationId}/read`,
    );
    return response.data?.data ?? null;
  },

  markAsUnread: async (notificationId) => {
    const response = await apiClient.patch(
      `/notifications/${notificationId}/unread`,
    );
    return response.data?.data ?? null;
  },

  markAllAsRead: async () => {
    const response = await apiClient.patch("/notifications/read-all");
    return response.data?.data ?? null;
  },
};
