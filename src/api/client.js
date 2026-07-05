const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'tenant_access_token';

const storage = typeof window !== 'undefined' ? window.localStorage : null;

function getStoredToken() {
  return storage?.getItem(TOKEN_KEY) || '';
}

function setStoredToken(token) {
  if (!storage) {
    return;
  }
  if (token) {
    storage.setItem(TOKEN_KEY, token);
  } else {
    storage.removeItem(TOKEN_KEY);
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {
    'Content-Type': 'application/json',
  };

  const token = getStoredToken();
  if (auth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.message || 'Request failed');
    error.status = response.status;
    error.data = payload;
    throw error;
  }

  return payload;
}

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function buildEntityApi(entityName) {
  return {
    list: async (sort = '-created_date', limit) => {
      const searchParams = new URLSearchParams();
      if (sort) searchParams.set('sort', sort);
      if (limit !== undefined) searchParams.set('limit', String(limit));
      const payload = await request(`/entities/${entityName}?${searchParams.toString()}`);
      return payload.data || [];
    },
    filter: async (filters = {}, sort = '-created_date', limit) => {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.set(key, String(value));
        }
      }
      if (sort) searchParams.set('sort', sort);
      if (limit !== undefined) searchParams.set('limit', String(limit));
      const payload = await request(`/entities/${entityName}?${searchParams.toString()}`);
      return payload.data || [];
    },
    create: async (data) => {
      const payload = await request(`/entities/${entityName}`, {
        method: 'POST',
        body: data,
      });
      return payload.data;
    },
    update: async (id, data) => {
      const payload = await request(`/entities/${entityName}/${id}`, {
        method: 'PATCH',
        body: data,
      });
      return payload.data;
    },
    delete: async (id) => {
      const payload = await request(`/entities/${entityName}/${id}`, {
        method: 'DELETE',
      });
      return payload.data;
    },
  };
}

export const apiClient = {
  auth: {
    register: async ({ email, password, full_name, fullName }) => {
      const payload = await request('/auth/register', {
        method: 'POST',
        body: { email, password, full_name: full_name || fullName || null },
        auth: false,
      });
      if (payload.access_token) {
        setStoredToken(payload.access_token);
      }
      return payload;
    },
    loginViaEmailPassword: async (email, password) => {
      const payload = await request('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      if (payload.access_token) {
        setStoredToken(payload.access_token);
      }
      return payload;
    },
    loginWithProvider: async (provider, redirectPath = '/') => {
      if (typeof window !== 'undefined') {
        window.alert(`${provider} login is not configured in the local backend. Use email and password instead.`);
        if (redirectPath) {
          window.location.assign(redirectPath);
        }
      }
    },
    me: async () => {
      const payload = await request('/auth/me');
      return payload.user;
    },
    logout: async (redirectUrl) => {
      setStoredToken('');
      if (typeof window !== 'undefined' && redirectUrl) {
        window.location.assign(redirectUrl);
      }
    },
    redirectToLogin: (redirectUrl) => {
      if (typeof window === 'undefined') {
        return;
      }
      const target = redirectUrl ? `/login?redirect=${encodeURIComponent(redirectUrl)}` : '/login';
      window.location.assign(target);
    },
    setToken: (token) => setStoredToken(token),
    resetPasswordRequest: async (email) => {
      return request('/auth/reset-password-request', {
        method: 'POST',
        body: { email },
        auth: false,
      });
    },
    resetPassword: async ({ resetToken, newPassword }) => {
      return request('/auth/reset-password', {
        method: 'POST',
        body: { resetToken, newPassword },
        auth: false,
      });
    },
    verifyOtp: async () => {
      throw new Error('OTP verification is not used by the local backend.');
    },
    resendOtp: async () => {
      throw new Error('OTP verification is not used by the local backend.');
    },
  },
  entities: {
    Property: buildEntityApi('Property'),
    Lease: buildEntityApi('Lease'),
    Payment: buildEntityApi('Payment'),
  },
  integrations: {
    Core: {
      UploadFile: async ({ file }) => {
        const dataUrl = await fileToDataUrl(file);
        const payload = await request('/uploads', {
          method: 'POST',
          body: {
            fileName: file.name,
            mimeType: file.type,
            dataUrl,
          },
        });
        return { file_url: payload.file_url };
      },
    },
  },
};