import axios from "axios";

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8080")
  .trim()
  .replace(/\/+$/, "");

// Ensure Axios always includes cookies for cross-origin requests
axios.defaults.withCredentials = true;

// Active CSRF token in memory (for cross-domain deployments where document.cookie cannot read cross-origin cookies)
let activeCsrfToken = null;
let pendingCsrfFetch = null;

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

export const setCsrfToken = (token) => {
  if (token) {
    activeCsrfToken = token;
    axios.defaults.headers.common["x-csrf-token"] = token;
  } else {
    activeCsrfToken = null;
    delete axios.defaults.headers.common["x-csrf-token"];
  }
};

export const getCsrfToken = () => activeCsrfToken;

const readCookieCsrfToken = () => {
  if (typeof document !== "undefined" && document.cookie) {
    const match = document.cookie.match(/(?:^|;\s*)vortex_csrf_token=([^;]+)/);
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
};

export const fetchCsrfToken = async () => {
  if (pendingCsrfFetch) return pendingCsrfFetch;

  pendingCsrfFetch = (async () => {
    try {
      const res = await axios.get(`${API_URL}/api/v1/csrf-token`, {
        withCredentials: true,
      });
      if (res.data?.csrfToken) {
        setCsrfToken(res.data.csrfToken);
        return res.data.csrfToken;
      }
    } catch (err) {
      console.warn("Could not fetch CSRF token:", err.message);
    } finally {
      pendingCsrfFetch = null;
    }
    return null;
  })();

  return pendingCsrfFetch;
};

// Request interceptor: ensure CSRF token is available and attach x-csrf-token header
axios.interceptors.request.use(
  async (config) => {
    if (!config.headers) {
      config.headers = {};
    }

    const method = (config.method || "get").toLowerCase();
    const url = config.url || "";
    const isAuthEntrypoint =
      url.includes("/api/v1/user/login") ||
      url.includes("/api/v1/user/register") ||
      url.includes("/api/v1/csrf-token");

    let token = activeCsrfToken || readCookieCsrfToken();

    if (!token && MUTATING_METHODS.has(method) && !isAuthEntrypoint) {
      token = await fetchCsrfToken();
    }

    if (token) {
      config.headers["x-csrf-token"] = token;
    }

    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor: recover once if a stale/missing CSRF token triggers 403
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const status = error?.response?.status;
    const msg = error?.response?.data?.message || "";

    if (
      status === 403 &&
      typeof msg === "string" &&
      msg.toLowerCase().includes("csrf") &&
      config &&
      !config._csrfRetried &&
      !config.url?.includes("/api/v1/csrf-token")
    ) {
      config._csrfRetried = true;
      setCsrfToken(null);
      const freshToken = await fetchCsrfToken();
      if (freshToken) {
        config.headers = config.headers || {};
        config.headers["x-csrf-token"] = freshToken;
        return axios(config);
      }
    }

    return Promise.reject(error);
  },
);

export const isRequestCanceled = (error, signal) =>
  Boolean(
    axios.isCancel(error) || error?.name === "CanceledError" || signal?.aborted,
  );

export const formatApiError = (error, fallback = "Something went wrong") => {
  const status = error?.response?.status;
  const dataMsg = error?.response?.data?.message;

  if (status === 429) {
    const retryHeader =
      error.response?.headers?.["retry-after"] ||
      error.response?.data?.retryAfter;
    const seconds = Number(retryHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `${dataMsg || "Too many requests."} Try again in ${seconds}s.`;
    }
    return dataMsg || "Too many requests. Please slow down.";
  }

  if (dataMsg) return dataMsg;
  if (error?.message === "Network Error") {
    return "Network error. Check your connection.";
  }
  return fallback;
};

export default axios;
