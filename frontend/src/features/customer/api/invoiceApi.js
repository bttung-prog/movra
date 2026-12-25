import { apiClient } from "@/lib/axios";

export const invoiceApi = {
  getMyInvoices: async (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== undefined && value !== null,
      ),
    );
    const response = await apiClient.get("/invoices/my-invoices", {
      params: cleanParams,
    });
    const data = response.data?.data ?? {};
    return {
      invoices: data.invoices ?? data.data ?? [],
      pagination: data.pagination ?? {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1,
      },
    };
  },

  getById: async (invoiceId) => {
    const response = await apiClient.get(`/invoices/${invoiceId}`);
    return response.data?.data ?? null;
  },

  getByCode: async (invoiceCode) => {
    const response = await apiClient.get(
      `/invoices/code/${encodeURIComponent(invoiceCode.trim())}`,
    );
    return response.data?.data ?? null;
  },
};
