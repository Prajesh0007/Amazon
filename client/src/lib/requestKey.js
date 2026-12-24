import { useRef } from 'react';

/**
 * A key for each request a form makes. Sending the same thing again after a dropped connection uses the same key, so the
 * server gives back what it already made. A changed form, or a new one after success, gets a new key.
 */
export function useRequestKey() {
  const last = useRef({});
  return {
    sign: (body) => {
      const text = JSON.stringify(body);
      if (last.current.text !== text) last.current = { text, key: crypto.randomUUID() };
      return { ...body, requestKey: last.current.key };
    },
    done: () => { last.current = {}; },
  };
}
