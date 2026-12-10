import { create } from 'zustand';
import { Studio, User } from '../types';

function getOrCreateDeviceToken(): string {
  const existing = localStorage.getItem('ss_device_token');
  if (existing) return existing;
  const generated = `dev_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  localStorage.setItem('ss_device_token', generated);
  return generated;
}

interface AppState {
  token: string | null;
  user: User | null;
  studio: Studio | null;
  theme: 'light' | 'dark';
  deviceToken: string;
  setAuth: (payload: { token: string; user: User; studio?: Studio | null }) => void;
  setStudio: (studio: Studio | null) => void;
  logout: () => void;
  toggleTheme: () => void;
}

export const useAppStore = create<AppState>((set) => {
  const savedUser = localStorage.getItem('ss_user');
  const savedStudio = localStorage.getItem('ss_studio');
  const savedTheme = (localStorage.getItem('ss_theme') as 'light' | 'dark') || 'light';

  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  }

  return {
    token: localStorage.getItem('ss_token'),
    user: savedUser ? JSON.parse(savedUser) : null,
    studio: savedStudio ? JSON.parse(savedStudio) : null,
    theme: savedTheme,
    deviceToken: getOrCreateDeviceToken(),

    setAuth: ({ token, user, studio = null }) => {
      localStorage.setItem('ss_token', token);
      localStorage.setItem('ss_user', JSON.stringify(user));
      if (studio) {
        localStorage.setItem('ss_studio', JSON.stringify(studio));
      } else {
        localStorage.removeItem('ss_studio');
      }
      set({ token, user, studio });
    },

    setStudio: (studio) => {
      if (studio) {
        localStorage.setItem('ss_studio', JSON.stringify(studio));
      } else {
        localStorage.removeItem('ss_studio');
      }
      set({ studio });
    },

    logout: () => {
      localStorage.removeItem('ss_token');
      localStorage.removeItem('ss_user');
      localStorage.removeItem('ss_studio');
      set({ token: null, user: null, studio: null });
    },

    toggleTheme: () =>
      set((state) => {
        const next = state.theme === 'light' ? 'dark' : 'light';
        localStorage.setItem('ss_theme', next);
        if (next === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        return { theme: next };
      }),
  };
});
