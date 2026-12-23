import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/apiClient';

const snapshot = ({ _id, name, price, images, serviceType, category, stock, isVeg, rating, numReviews, place, choices }) => ({
  _id, name, price, images: images?.slice(0, 1), serviceType, category, stock, isVeg, rating, numReviews, place, choices,
});

/** Saved items and recently viewed items. Lists of products come straight from the API instead. */
const useProductStore = create(
  persist(
    (set, get) => {
      const save = () => {
        if (get().owner) api.put('/auth/wishlist', { items: get().saved.map(({ product, list }) => ({ product: product._id, list })) }).catch(() => {});
      };
      return {
        saved: [], // [{ product, list, price }], where price is what it cost when it was saved
        viewed: [],
        owner: null,

        toggleSaved: (product) => {
          const exists = get().saved.some((item) => item.product._id === product._id);
          set({ saved: exists ? get().saved.filter((item) => item.product._id !== product._id) : [{ product: snapshot(product), list: 'General', price: product.price }, ...get().saved] });
          save();
          return !exists;
        },
        moveSaved: (id, list) => {
          set({ saved: get().saved.map((item) => (item.product._id === id ? { ...item, list } : item)) });
          save();
        },
        addViewed: (product) => set({ viewed: [snapshot(product), ...get().viewed.filter((p) => p._id !== product._id)].slice(0, 12) }),
        clearViewed: () => set({ viewed: [] }),

        attach: async (userId) => {
          const returning = get().owner === userId;
          if (get().owner && !returning) get().detach(); // Never someone else's list.
          const local = returning ? [] : get().saved;
          try {
            const { data } = await api.get('/auth/wishlist');
            const merged = new Map([...local, ...data.items].map((item) => [item.product._id, { product: snapshot(item.product), list: item.list, price: item.price }]));
            set({ saved: [...merged.values()], owner: userId });
            if (local.length) save();
          } catch {
            // A visitor's list stays as it is and is merged on the next visit.
          }
        },
        detach: () => set({ saved: [], viewed: [], owner: null }),
      };
    },
    { name: 'saved', version: 2, partialize: ({ saved, viewed, owner }) => ({ saved, viewed, owner }), migrate: () => ({ saved: [], viewed: [], owner: null }) },
  ),
);

export default useProductStore;
