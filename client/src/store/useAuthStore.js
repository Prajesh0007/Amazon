import { create } from 'zustand';
import api, { refreshSession, setAccessToken, whenSessionLost } from '../api/apiClient';

let whenSignedOut = () => {};
/** Runs when the server confirms at start-up that nobody is signed in. */
export const onSignedOutAtStart = (callback) => {
  whenSignedOut = callback;
};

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
        const session = await refreshSession();
        accept(session);
        if (!session.user) whenSignedOut(); // The server is sure, so nothing of the last person stays here.
      } catch {
        set({ ready: true });
      }
    },
    accept,
    /** An admin's password alone answers { needsCode: true } and signs nobody in. */
    signIn: async (email, password, code) => {
      const { data } = await api.post('/auth/login', { email, password, code }, { skipRefresh: true });
      return data.needsCode ? data : accept(data);
    },
    signUp: async (name, email, password) => accept((await api.post('/auth/register', { name, email, password }, { skipRefresh: true })).data),
    changePassword: async (currentPassword, newPassword) => accept((await api.post('/auth/password', { currentPassword, newPassword })).data),
    updateProfile: async (changes) => {
      const { data } = await api.patch('/auth/me', changes);
      set({ user: data.user });
    },
    addAddress: async (address) => set({ user: (await api.post('/auth/addresses', address)).data.user }),
    removeAddress: async (id) => set({ user: (await api.delete(`/auth/addresses/${id}`)).data.user }),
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
