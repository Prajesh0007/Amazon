import { create } from 'zustand';
import api from '../api/apiClient';
import wave from '../lib/wave';

const savedTheme = () => localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const paint = (theme) => {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0e1b2a' : '#eaf1f4');
};

const useAppStore = create((set, get) => ({
  theme: 'light',
  // What the server can do right now. Null until it answers.
  health: null,

  start: async () => {
    const theme = savedTheme();
    paint(theme);
    set({ theme });
    try {
      set({ health: (await api.get('/health')).data });
    } catch {
      set({ health: { status: 'unreachable', database: 'offline', signIn: false, aiWriting: false } });
      setTimeout(get().start, 10_000); // One lost request must not leave the page saying there are no accounts.
    }
  },
  toggleTheme: () => {
    const theme = get().theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', theme);
    wave(() => {
      paint(theme);
      set({ theme });
    });
  },
}));

export const isDemo = (state) => state.health !== null && !state.health.signIn;

export default useAppStore;
