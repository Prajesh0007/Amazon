import { Bell } from 'lucide-react';
import api from '../api/apiClient';
import { dayAndTime } from '../lib/format';
import { useApi, useInterval, useMenu } from '../lib/hooks';
import { Link } from './Link';

/** The bell: what changed with this person's orders, bookings and questions. */
export default function Updates() {
  const { box, open, setOpen } = useMenu();
  const { data, reload, setData } = useApi('/notices');
  useInterval(reload, 45_000);
  const unread = data?.unread || 0;
  const toggle = () => {
    setOpen(!open);
    if (open || !unread) return;
    api.post('/notices/read').then(() => setData((old) => ({ ...old, unread: 0 }))).catch(() => {});
  };
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls="updates" aria-label={unread ? `Updates, ${unread} new` : 'Updates'} className="relative grid size-10 place-items-center rounded-[10px] hover:bg-haze sm:size-11">
        <Bell size={21} aria-hidden="true" />
        {unread > 0 && <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-[6px] bg-brick px-1 text-sm font-bold leading-none text-paper">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div id="updates" className="block-card turn-over fixed inset-x-3 top-16 z-40 max-h-[70dvh] overflow-y-auto p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-13 sm:w-96">
          <h2 className="px-3 py-2 text-xl">Updates</h2>
          {!data?.notices.length && <p className="px-3 pb-3 text-soft">News about your orders, bookings and questions will appear here.</p>}
          <ul>
            {data?.notices.map((notice) => (
              <li key={notice._id}><Link to={notice.link || '/'} onClick={() => setOpen(false)} className="block rounded-[8px] px-3 py-2 hover:bg-haze"><span className={notice.readAt ? '' : 'font-semibold'}>{notice.text}</span><span className="block text-base text-soft">{dayAndTime(notice.createdAt)}</span></Link></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
