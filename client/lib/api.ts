import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const getBaseUrl = () => {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  
  // On web, use relative URLs - the Express server proxies API requests
  if (Platform.OS === 'web') {
    // For web, we need to hit Express on port 5000
    // Use absolute URL since webview is on port 8081 (Metro)
    if (typeof window !== 'undefined' && window.location) {
      const hostname = window.location.hostname;
      // In Replit dev environment, access Express via port 5000
      if (hostname.includes('replit') || hostname.includes('kirk')) {
        return `https://${hostname}:5000`;
      }
    }
    return '';
  }
  
  // On mobile (iOS/Android), use the domain with port 5000
  if (domain) {
    // Domain format is "xyz.kirk.replit.dev:5000"
    // Use it with https to access Express server on port 5000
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
