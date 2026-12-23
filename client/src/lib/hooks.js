import { useCallback, useEffect, useRef, useState } from 'react';
import api, { fieldsFrom, messageFrom } from '../api/apiClient';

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

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Amazon Clone` : 'Amazon Clone: a demo town of seven shops';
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
