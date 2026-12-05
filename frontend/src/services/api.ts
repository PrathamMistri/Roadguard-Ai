import axios from 'axios';
import {
  Accident,
  Ambulance,
  Dispatch,
  NotificationItem,
  DashboardStats,
  User,
} from '../types';

const API_BASE = '/api';

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('roadguard_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const accidentsApi = {
  getAll: (status?: string, severity?: string) =>
    api.get<Accident[]>('/accidents', { params: { status, severity } }),
  getById: (id: string) => api.get<Accident>(`/accidents/${id}`),
  create: (data: Partial<Accident>) => api.post<Accident>('/accidents', data),
  update: (id: string, data: Partial<Accident>) => api.patch<Accident>(`/accidents/${id}`, data),
  verify: (id: string, confirmed: boolean, severity?: string) =>
    api.post<Accident>(`/accidents/${id}/verify`, { confirmed, severity }),
  markFalseAlarm: (id: string) => api.post<Accident>(`/accidents/${id}/false-alarm`),
};

export const ambulancesApi = {
  getAll: (status?: string) => api.get<Ambulance[]>('/ambulances', { params: { status } }),
  getNearby: (latitude: number, longitude: number, radius_km = 25) =>
    api.get<Ambulance[]>('/ambulances/nearby', { params: { latitude, longitude, radius_km } }),
  getById: (id: string) => api.get<Ambulance>(`/ambulances/${id}`),
  updateStatus: (id: string, status: string) =>
    api.patch<Ambulance>(`/ambulances/${id}/status`, { status }),
  updateLocation: (id: string, latitude: number, longitude: number) =>
    api.post<Ambulance>(`/ambulances/${id}/location`, { latitude, longitude }),
};

export const dispatchApi = {
  getAll: () => api.get<Dispatch[]>('/dispatch'),
  create: (accidentId: string, ambulanceId?: string) =>
    api.post<Dispatch>('/dispatch', { accident_id: accidentId, ambulance_id: ambulanceId }),
  accept: (dispatchId: number) => api.post<Dispatch>(`/dispatch/${dispatchId}/accept`),
  reject: (dispatchId: number, reason?: string) =>
    api.post<Dispatch>(`/dispatch/${dispatchId}/reject`, { accepted: false, rejection_reason: reason }),
};

export const detectionApi = {
  getStatus: () => api.get('/detection/status'),
  start: (sourceType = 'DEMO', streamUrl?: string) => {
    const formData = new FormData();
    formData.append('source_type', sourceType);
    if (streamUrl) formData.append('stream_url', streamUrl);
    return api.post('/detection/start', formData);
  },
  stop: () => api.post('/detection/stop'),
  uploadVideo: (file: File, location?: { address?: string; latitude?: number; longitude?: number }) => {
    const formData = new FormData();
    formData.append('file', file);
    if (location?.address) formData.append('address', location.address);
    if (location?.latitude !== undefined) formData.append('latitude', String(location.latitude));
    if (location?.longitude !== undefined) formData.append('longitude', String(location.longitude));
    return api.post('/detection/upload-video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  analyzeSample: () => api.post('/detection/analyze-sample'),
  simulate: () => api.post('/detection/simulate'),
};

export const analyticsApi = {
  getDashboardStats: () => api.get<DashboardStats>('/analytics/dashboard'),
  getAccidentAnalytics: () => api.get('/analytics/accidents'),
  getResponseTimes: () => api.get('/analytics/response-times'),
};

export const notificationsApi = {
  getAll: (limit = 50) => api.get<NotificationItem[]>('/notifications', { params: { limit } }),
  sendTest: (data: { recipient: string; notification_type: string; title: string; message: string }) =>
    api.post<NotificationItem>('/notifications/test', data),
};

export const systemApi = {
  getBootstrap: () =>
    api.get<{
      accidents: Accident[];
      ambulances: Ambulance[];
      stats: DashboardStats;
      notifications: NotificationItem[];
    }>('/system/bootstrap'),
  getStatus: () => api.get('/system/status'),
  getHealth: () => api.get('/system/health'),
};

export const authApi = {
  login: (username: string, password: string) =>
    api.post<{ access_token: string; token_type: string; user: User }>('/auth/login', { username, password }),
  register: (data: {
    full_name: string;
    email: string;
    password: string;
    role: 'OPERATOR' | 'AMBULANCE_DRIVER';
  }) => api.post<{ access_token: string; token_type: string; user: User }>('/auth/register', data),
  me: () => api.get<User>('/auth/me'),
  getUsers: () => api.get<User[]>('/auth/users'),
  createUser: (data: {
    username: string;
    email: string;
    full_name: string;
    password: string;
    role: 'OPERATOR' | 'AMBULANCE_DRIVER';
    phone_number?: string;
  }) => api.post<User>('/auth/users', data),
  toggleUser: (userId: number) => api.patch<User>(`/auth/users/${userId}/toggle`),
};
