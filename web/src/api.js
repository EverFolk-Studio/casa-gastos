const API_BASE = '/api';

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'same-origin',
    headers
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Error de red' }));
    const error = new Error(err.error || `HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  register: (data) => request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  deleteAccount: () => request('/auth/account', { method: 'DELETE' }),
  me: () => request('/auth/me'),

  createList: (data) => request('/lists', { method: 'POST', body: JSON.stringify(data) }),
  deleteList: (id) => request(`/lists/${id}`, { method: 'DELETE' }),
  inviteToList: (listId, email) =>
    request(`/lists/${listId}/invite`, { method: 'POST', body: JSON.stringify({ email }) }),
  joinByCode: (invite_code) =>
    request('/lists/join', { method: 'POST', body: JSON.stringify({ invite_code }) }),
  acceptInvitation: (id) => request(`/invitations/${id}/accept`, { method: 'POST' }),
  declineInvitation: (id) => request(`/invitations/${id}/decline`, { method: 'POST' }),

  getSummary: (month, listId) =>
    request(`/summary?month=${encodeURIComponent(month)}&list_id=${encodeURIComponent(listId)}`),
  getIncomes: (month, listId) =>
    request(`/incomes?month=${encodeURIComponent(month)}&list_id=${encodeURIComponent(listId)}`),
  createIncome: (data) => request('/incomes', { method: 'POST', body: JSON.stringify(data) }),
  deleteIncome: (id) => request(`/incomes/${id}`, { method: 'DELETE' }),
  getFixedExpenses: (listId) =>
    request(`/fixed-expenses?list_id=${encodeURIComponent(listId)}`),
  createFixedExpense: (data) => request('/fixed-expenses', { method: 'POST', body: JSON.stringify(data) }),
  updateFixedExpense: (id, data) => request(`/fixed-expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteFixedExpense: (id) => request(`/fixed-expenses/${id}`, { method: 'DELETE' }),
  getExpenses: (month, listId, category = 'all') =>
    request(`/expenses?month=${encodeURIComponent(month)}&list_id=${encodeURIComponent(listId)}&category=${encodeURIComponent(category)}`),
  createExpense: (data) => request('/expenses', { method: 'POST', body: JSON.stringify(data) }),
  updateExpense: (id, data) => request(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' })
};
