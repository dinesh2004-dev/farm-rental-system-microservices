export const STORAGE_KEYS = {
  token: "jwt_token",
  gatewayUrl: "agrirent_gateway_url"
};

export function getDefaultGatewayUrl() {
  if (window.location.protocol === "file:") {
    return "http://localhost:8088";
  }
  return `${window.location.protocol}//${window.location.hostname}:8088`;
}

export function getGatewayBaseUrl() {
  const saved = localStorage.getItem(STORAGE_KEYS.gatewayUrl);
  return (saved || getDefaultGatewayUrl()).replace(/\/+$/, "");
}

export function setGatewayBaseUrl(url) {
  const cleaned = url.trim().replace(/\/+$/, "");
  localStorage.setItem(STORAGE_KEYS.gatewayUrl, cleaned);
  return cleaned;
}

export function resetGatewayBaseUrl() {
  localStorage.removeItem(STORAGE_KEYS.gatewayUrl);
  return getDefaultGatewayUrl();
}

export function parseJwt(token) {
  try {
    const payload = token.split(".")[1];
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(normalized)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getStoredSession() {
  const token = localStorage.getItem(STORAGE_KEYS.token);
  if (!token) return null;

  const claims = parseJwt(token);
  if (!claims) return null;

  if (claims.exp && claims.exp * 1000 < Date.now()) {
    localStorage.removeItem(STORAGE_KEYS.token);
    return null;
  }

  const rawRoles = Array.isArray(claims.roles) ? claims.roles : [];
  const primaryRole = (rawRoles[0] || "Renter").replace(/^ROLE_/, "");

  return {
    token,
    userId: claims.sub,
    email: claims.email || "Farmer",
    role: primaryRole,
    roles: rawRoles
  };
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem(STORAGE_KEYS.token);
  const headers = {
    ...(options.headers || {})
  };

  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token && !options.skipAuth) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${getGatewayBaseUrl()}${path}`, {
    ...options,
    headers
  });

  const text = await response.text();
  let data = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Keep plain text responses (e.g., JWT string from /api/auth/login)
  }

  if (!response.ok) {
    const errorMessage =
      (data && typeof data === "object" && (data.message || data.error)) ||
      (typeof data === "string" && data) ||
      `Request failed with status ${response.status}`;
    throw new Error(errorMessage);
  }

  return data;
}
