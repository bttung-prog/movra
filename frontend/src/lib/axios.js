import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1";

const AUTH_NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/register/verify-otp",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/refresh-token",
  "/auth/logout",
];

let authHandlers = {
  getAccessToken: () => null,
  setAccessToken: () => {},
  onAuthFailure: () => {},
};

export const configureAuthHandlers = (handlers) => {
  authHandlers = { ...authHandlers, ...handlers };
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise = null;

const requestNewAccessToken = async () => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post("/auth/refresh-token")
      .then((response) => {
        const accessToken = response.data?.data?.accessToken;
        if (!accessToken) {
          throw new Error("Missing accessToken in refresh response");
        }
        authHandlers.setAccessToken(accessToken);
        return accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

apiClient.interceptors.request.use(
  (config) => {
    const token = authHandlers.getAccessToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || "";

    const isAuthExcluded = AUTH_NO_REFRESH_PATHS.some((path) =>
      requestUrl.includes(path),
    );

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.skipAuthRefresh ||
      isAuthExcluded
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const newAccessToken = await requestNewAccessToken();
      originalRequest.headers = {
        ...originalRequest.headers,
        Authorization: `Bearer ${newAccessToken}`,
      };
      return apiClient(originalRequest);
    } catch (refreshError) {
      authHandlers.onAuthFailure();
      return Promise.reject(refreshError);
    }
  },
);

export const generateIdempotencyKey = () => crypto.randomUUID();

export const withIdempotencyKey = (
  config = {},
  key = generateIdempotencyKey(),
) => ({
  ...config,
  headers: {
    ...config.headers,
    "Idempotency-Key": key,
  },
});

export const getApiErrorMessage = (error, fallback = "Đã có lỗi xảy ra") => {
  const data = error?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors[0];
  }
  if (data?.message) {
    return data.message;
  }
  if (error?.code === "ECONNABORTED") {
    return "Yêu cầu quá thời gian chờ. Vui lòng thử lại.";
  }
  if (
    error?.code === "ERR_NETWORK" ||
    (error?.isAxiosError && !error?.response)
  ) {
    return "Không thể kết nối đến máy chủ. Vui lòng thử lại sau.";
  }
  return error?.message || fallback;
};
