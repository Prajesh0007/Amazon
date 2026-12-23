import { create } from 'zustand';
import api, { refreshSession, setAccessToken, whenSessionLost } from '../api/apiClient';

const useAuthStore = create((set) => {
  const accept = ({ user, accessToken }) => {
    setAccessToken(accessToken);
    set({ user, ready: true });
    return user;
  };
  const forget = () => {
    setAccessToken(null);
    set({ user: null });
  };
  whenSessionLost(forget);

  return {
    user: null,
    // False until we know whether this browser is already signed in, so protected pages can wait.
    ready: false,

    start: async () => {
      localStorage.removeItem('userInfo'); // The old version kept a token here.
      try {
        accept(await refreshSession());
      } catch {
        set({ ready: true });
      }
    },
    signIn: async (email, password) => accept((await api.post('/auth/login', { email, password }, { skipRefresh: true })).data),
    signUp: async (name, email, password) => accept((await api.post('/auth/register', { name, email, password }, { skipRefresh: true })).data),
    changePassword: async (currentPassword, newPassword) => accept((await api.post('/auth/password', { currentPassword, newPassword })).data),
    updateProfile: async (changes) => {
      const { data } = await api.patch('/auth/me', changes);
      set({ user: data.user });
    },
    signOut: async () => {
      await api.post('/auth/logout', null, { skipRefresh: true }).catch(() => {});
      forget();
    },
    signOutEverywhere: async () => {
      await api.post('/auth/logout-all');
      forget();
    },
  };
});

export default useAuthStore;
