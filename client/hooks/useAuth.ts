import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../lib/api';

interface User {
  id: number;
  email: string;
  name?: string;
  age?: number;
  height?: string;
  weight?: string;
  sport?: string;
  goal?: string;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  updateUser: (data: Partial<User>) => void;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  login: async (email: string) => {
    try {
      const response = await api.auth.login(email);
      await AsyncStorage.setItem('sessionId', response.sessionId);
      set({ user: response.user, isAuthenticated: true, isLoading: false });
    } catch (error: any) {
      console.error('Login error:', error);
      throw new Error(error?.message || 'Login failed');
    }
  },

  logout: async () => {
    try {
      await api.auth.logout();
    } catch (e) {}
    await AsyncStorage.removeItem('sessionId');
    set({ user: null, isAuthenticated: false });
  },

  loadUser: async () => {
    try {
      const sessionId = await AsyncStorage.getItem('sessionId');
      if (!sessionId) {
        set({ isLoading: false });
        return;
      }
      const response = await api.auth.me();
      set({ user: response.user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      await AsyncStorage.removeItem('sessionId');
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  updateUser: (data: Partial<User>) => {
    const current = get().user;
    if (current) {
      set({ user: { ...current, ...data } });
    }
  },
}));
