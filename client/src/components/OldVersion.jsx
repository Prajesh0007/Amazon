import { useEffect, useState } from 'react';
import useCartStore from '../store/useCartStore';
import { Button } from './ui';

const here = document.querySelector('script[type=module][src*="/assets/"]')?.getAttribute('src');
let looked = Date.now();

/** Coming back to a tab left open: the cart may have changed on another device, and the site may have been updated. */
export default function OldVersion() {
  const [old, setOld] = useState(false);
  useEffect(() => {
    const comeBack = async () => {
      if (document.hidden) return;
      const { owner, unsaved, attach } = useCartStore.getState();
      if (owner && !unsaved) attach(owner);
      if (!here || Date.now() - looked < 60_000) return;
      looked = Date.now();
      const page = await fetch('/', { cache: 'no-store' }).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
      if (page.includes('/assets/') && !page.includes(here)) setOld(true);
    };
    document.addEventListener('visibilitychange', comeBack);
    return () => document.removeEventListener('visibilitychange', comeBack);
  }, []);
  if (!old) return null;
  return <div role="status" className="flex flex-wrap items-center justify-center gap-3 bg-ink px-4 py-2 text-center text-haze">This site was updated while the page was open. <Button small onClick={() => window.location.reload()}>Load it again</Button></div>;
}
