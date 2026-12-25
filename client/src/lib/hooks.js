import { useCallback, useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useLocation } from 'react-router-dom';
import api, { fieldsFrom, messageFrom } from '../api/apiClient';
import useAppStore from '../store/useAppStore';
import { skyAt } from './daytime';

/**
 * Loads one address and reloads when the address or params change. A slow answer to an old
 * question is thrown away, and the previous data stays on screen while the next is loading.
 */
export function useApi(url, params) {
  const key = url ? `${url}?${JSON.stringify(params ?? {})}` : null;
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const split = key.indexOf('?');
    api
      .get(key.slice(0, split), { params: JSON.parse(key.slice(split + 1)), signal: controller.signal })
      .then(({ data }) => setState({ key, data, error: null }))
      .catch((error) => {
        // If a repeat of the same request fails, what is already on screen is still the best answer.
        if (!controller.signal.aborted) setState((old) => ({ key, data: old.key === key ? old.data : null, error: messageFrom(error) }));
      });
    return () => controller.abort();
  }, [key, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  const setData = useCallback((change) => setState((s) => ({ ...s, data: typeof change === 'function' ? change(s.data) : change })), []);
  const fresh = state.key === key;
  return { data: state.data, error: fresh ? state.error : null, loading: Boolean(key) && !fresh, reload, setData };
}

/** Runs something the person asked for, and keeps track of "busy" and what went wrong. */
export function useAction(action) {
  const [state, setState] = useState({ busy: false, error: null, fields: {} });
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  const run = useCallback(async (...args) => {
    setState({ busy: true, error: null, fields: {} });
    try {
      const result = await latest.current(...args);
      setState({ busy: false, error: null, fields: {} });
      return result;
    } catch (error) {
      setState({ busy: false, error: messageFrom(error), fields: fieldsFrom(error) });
      return undefined;
    }
  }, []);
  return { ...state, run };
}

/** The time, kept up to date while the page is open. */
export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), every);
  return now;
}

/** The sky over the city: what the clock says, or what was chosen. */
export function useSky() {
  const chosen = useAppStore((state) => state.sky);
  const now = useNow(60_000);
  return chosen || skyAt(new Date(now));
}

/** A menu that closes on Escape, on a press outside it, and when the page changes. */
export function useMenu() {
  const box = useRef(null);
  const { pathname } = useLocation();
  const [openAt, setOpenAt] = useState(null);
  const open = openAt === pathname;
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !box.current?.contains(event.target)) setOpenAt(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return { box, open, setOpen: (value) => setOpenAt(value ? pathname : null) };
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${tr(title)} | Amazon Clone` : 'Amazon Clone: a demo town of seven shops';
  }, [title]);
}

/** Repeats a check while something is in progress, and stops when the tab is hidden. */
export function useInterval(callback, delay) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  useEffect(() => {
    if (!delay) return undefined;
    const id = setInterval(() => {
      if (!document.hidden) latest.current();
    }, delay);
    return () => clearInterval(id);
  }, [delay]);
}

export function useDebounced(value, delay = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return settled;
}
