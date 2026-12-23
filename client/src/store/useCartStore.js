import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/apiClient';

export const MAX_QTY = 20;

// Only what the cart needs to draw itself. Prices shown at checkout come from the server.
const snapshot = ({ _id, name, price, images, serviceType, stock, isVeg }) => ({ _id, name, price, images: images?.slice(0, 1), serviceType, stock, isVeg });
const limit = (product, qty) => Math.max(0, Math.min(qty, MAX_QTY, product.stock ?? MAX_QTY));

let timer;

const useCartStore = create(
  persist(
    (set, get) => {
      /** Saves to the account shortly after the last change, so tapping + five times is one request. */
      const save = () => {
        clearTimeout(timer);
        if (!get().owner) return;
        set({ unsaved: true });
        timer = setTimeout(async () => {
          const { items } = get();
          try {
            await api.post('/cart', { items: items.map(({ product, qty }) => ({ product: product._id, qty })) });
            if (get().items === items) set({ unsaved: false });
          } catch {
            // Still marked as unsaved, so the next visit sends it again.
          }
        }, 600);
      };

      return {
        items: [],
        owner: null, // The account this cart belongs to, or null for a visitor.
        unsaved: false, // True until the account has the latest change.

        setQty: (product, qty) => {
          const next = limit(product, qty);
          const others = get().items.filter((item) => item.product._id !== product._id);
          const index = get().items.findIndex((item) => item.product._id === product._id);
          const items = next === 0 ? others : index === -1 ? [...others, { product: snapshot(product), qty: next }] : get().items.map((item, i) => (i === index ? { product: snapshot({ ...item.product, ...product }), qty: next } : item));
          set({ items });
          save();
        },
        add: (product, qty = 1) => {
          const current = get().items.find((item) => item.product._id === product._id)?.qty || 0;
          get().setQty(product, current + qty);
        },
        remove: (id) => {
          set({ items: get().items.filter((item) => item.product._id !== id) });
          save();
        },
        clear: () => {
          clearTimeout(timer);
          set({ items: [], unsaved: false });
        },

        /** Runs after sign-in. A visitor's cart is added to the account; a returning owner gets the saved one. */
        attach: async (userId) => {
          const returning = get().owner === userId;
          if (get().owner && !returning) get().detach(); // Never someone else's cart.
          // The page was closed or reloaded before the last change was sent: this device has the newer cart.
          if (returning && get().unsaved) return save();
          try {
            const { data } = await api.get('/cart');
            if (returning && get().unsaved) return undefined; // Changed while waiting, and already on its way.
            const local = returning ? [] : get().items;
            const merged = new Map(data.items.map((item) => [item.product._id, { product: snapshot(item.product), qty: item.qty }]));
            local.forEach((item) => {
              const saved = merged.get(item.product._id);
              merged.set(item.product._id, { ...item, qty: Math.max(item.qty, saved?.qty || 0) });
            });
            set({ items: [...merged.values()], owner: userId });
            if (local.length) save();
          } catch {
            // A visitor's items stay as they are and are merged on the next visit.
          }
          return undefined;
        },
        /** Runs after sign-out, so the next person on this device does not see the cart. */
        detach: () => {
          clearTimeout(timer);
          set({ items: [], owner: null, unsaved: false });
        },
      };
    },
    { name: 'cart', version: 2, partialize: ({ items, owner, unsaved }) => ({ items, owner, unsaved }), migrate: () => ({ items: [], owner: null }) },
  ),
);

export const countItems = (state) => state.items.reduce((sum, item) => sum + item.qty, 0);
export const sumItems = (state) => state.items.reduce((sum, item) => sum + item.qty * item.product.price, 0);

export default useCartStore;
