import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const getBaseUrl = () => {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  
  // On web, get the hostname and use port 5000 for API
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location) {
      const hostname = window.location.hostname;
      // In Replit, use external port 5000 for Express API
      // Check if we're already on port 5000 (accessed Express directly)
      if (window.location.port === '5000') {
        return '';
      }
      // Otherwise, construct URL to port 5000
      return `${window.location.protocol}//${hostname}:5000`;
    }
    return '';
  }
  
  // On mobile (iOS/Android), use external port 5000 for API
  if (domain) {
    const cleanDomain = domain.replace(/:5000$/, '');
    return `https://${cleanDomain}:5000`;
  }
  
  return 'http://localhost:5000';
};

export const API_BASE = getBaseUrl();

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: any;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options;
  
  const sessionId = await AsyncStorage.getItem('sessionId');
  
  const config: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
      ...headers,
    },
    credentials: 'include',
  };

  if (body && method !== 'GET') {
    config.body = JSON.stringify(body);
  }

  const url = `${API_BASE}${endpoint}`;
  console.log('API Request:', method, url);
  
  try {
    const response = await fetch(url, config);
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Request failed' }));
      throw new Error(error.message || error.error || 'Request failed');
    }

    return response.json();
  } catch (err: any) {
    console.error('API Error:', err);
    if (err.message === 'Network request failed') {
      throw new Error('Cannot connect to server. Please check your connection.');
    }
    throw err;
  }
}

export const api = {
  auth: {
    login: (email: string) => apiRequest<{ user: any; sessionId: string }>('/api/auth/login', { method: 'POST', body: { email } }),
    logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
    me: () => apiRequest<{ user: any }>('/api/auth/me'),
  },
  user: {
    update: (data: any) => apiRequest('/api/user', { method: 'PUT', body: data }),
  },
  injuries: {
    list: () => apiRequest<{ injuries: any[] }>('/api/injuries'),
    active: () => apiRequest<{ injury: any }>('/api/injuries/active'),
    create: (data: any) => apiRequest('/api/injuries', { method: 'POST', body: data }),
  },
  calendar: {
    month: (year: number, month: number) => apiRequest<{ days: any[]; streak: number }>(`/api/calendar/${year}/${month}`),
    day: (date: string) => apiRequest<{ plan: any; checklist: any[]; diary: any; recap: any }>(`/api/calendar/day/${date}`),
    generatePlan: (date: string) => apiRequest(`/api/calendar/day/${date}/generate`, { method: 'POST' }),
    updateChecklist: (date: string, data: any) => apiRequest(`/api/calendar/day/${date}/checklist`, { method: 'POST', body: data }),
    saveDiary: (date: string, data: any) => apiRequest(`/api/calendar/day/${date}/diary`, { method: 'POST', body: data }),
    generateRecap: (date: string) => apiRequest(`/api/calendar/day/${date}/recap`, { method: 'POST' }),
  },
  search: {
    library: () => apiRequest<{ bodyParts: any }>('/api/search/library'),
    ai: (query: string) => apiRequest<{ result: string }>('/api/search/ai', { method: 'POST', body: { query } }),
  },
  home: {
    dashboard: () => apiRequest<{ streak: number; activeInjury: any; todayDiary: any }>('/api/home'),
  },
};
