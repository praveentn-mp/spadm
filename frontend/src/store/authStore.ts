import { create } from 'zustand';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (user: User, token: string) => void;
  logout: () => void;
  setUser: (user: User) => void;
  initAuth: () => void;
}

const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,

  login: (user: User, token: string) => {
    localStorage.setItem('spadm_token', token);
    localStorage.setItem('spadm_user', JSON.stringify(user));
    set({ user, token, isAuthenticated: true });
  },


  logout: () => {
    localStorage.removeItem('spadm_token');
    localStorage.removeItem('spadm_user');
    set({ user: null, token: null, isAuthenticated: false });
  },

  setUser: (user: User) => {
    localStorage.setItem('spadm_user', JSON.stringify(user));
    set({ user });
  },

  initAuth: () => {
    const token = localStorage.getItem('spadm_token');
    const userStr = localStorage.getItem('spadm_user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr) as User;
        set({ user, token, isAuthenticated: true });
      } catch {
        localStorage.removeItem('spadm_token');
        localStorage.removeItem('spadm_user');
      }
    }
  },
}));

export default useAuthStore;
