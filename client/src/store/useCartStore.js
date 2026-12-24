import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/apiClient';
import { linePrice, stockOf, usualChoice } from '../lib/price';

export const MAX_QTY = 20;

// Only what the cart needs to draw itself. Prices shown at checkout come from the server.
const snapshot = ({ _id, name, price, images, serviceType, stock, isVeg, choices, variants }) => ({ _id, name, price, images: images?.slice(0, 1), serviceType, stock, isVeg, choices, variants });
// The same shirt in two sizes is two lines.
const same = (id, choice = '') => (item) => item.product._id === id && (item.choice || '') === choice;
const keyOf = (item) => `${item.product._id}|${item.choice || ''}`;
const limit = (product, qty, choice) => Math.max(0, Math.min(qty, MAX_QTY, stockOf(product, choice) ?? MAX_QTY));

/** What the server needs to know about each line. */
export const toLines = (items) => items.map(({ product, qty, choice }) => ({ product: product._id, qty, choice }));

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
            await api.post('/cart', { items: toLines(items) });
            if (get().items === items) set({ unsaved: false });
          } catch {
            // Still marked as unsaved, so the next visit sends it again.
          }
        }, 600);
      };

      return {
        items: [],
        owner: null, // The account this cart belongs to, or null for a visitor.
        code: '', // An offer chosen on a shop page, used at checkout.
        setCode: (code) => set({ code }),
        unsaved: false, // True until the account has the latest change.

        setQty: (product, qty, picked) => {
          const choice = usualChoice(product, picked);
          const next = limit(product, qty, choice);
          const isLine = same(product._id, choice);
          const others = get().items.filter((item) => !isLine(item));
          const index = get().items.findIndex(isLine);
          const items = next === 0 ? others : index === -1 ? [...others, { product: snapshot(product), qty: next, choice }] : get().items.map((item, i) => (i === index ? { product: snapshot({ ...item.product, ...product }), qty: next, choice } : item));
          set({ items });
          save();
        },
        add: (product, qty = 1, picked) => {
          const choice = usualChoice(product, picked);
          const current = get().items.find(same(product._id, choice))?.qty || 0;
          get().setQty(product, current + qty, choice);
        },
        remove: (id, choice = '') => {
          const isLine = same(id, choice);
          set({ items: get().items.filter((item) => !isLine(item)) });
          save();
        },
        /** After an order: what was in it leaves, the rest stays. The server has already done the same. */
        ordered: (lines) => {
          const gone = new Set(lines.map(keyOf));
          set({ items: get().items.filter((item) => !gone.has(keyOf(item))), code: '' });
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
            const merged = new Map(data.items.map((item) => [keyOf(item), { product: snapshot(item.product), qty: item.qty, choice: item.choice }]));
            local.forEach((item) => {
              const saved = merged.get(keyOf(item));
              merged.set(keyOf(item), { ...item, qty: Math.max(item.qty, saved?.qty || 0) });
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
          set({ items: [], owner: null, unsaved: false, code: '' });
        },
      };
    },
    { name: 'cart', version: 2, partialize: ({ items, owner, unsaved, code }) => ({ items, owner, unsaved, code }), migrate: () => ({ items: [], owner: null }) },
  ),
);

export const countItems = (state) => state.items.reduce((sum, item) => sum + item.qty, 0);
export const sumItems = (state) => state.items.reduce((sum, item) => sum + item.qty * linePrice(item), 0);

export default useCartStore;
