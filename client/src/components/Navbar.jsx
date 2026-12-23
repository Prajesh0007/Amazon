import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigation } from 'react-router-dom';
import { Link, useGo } from './Link';
import { ChevronDown, Heart, Moon, ShoppingCart, Sun, UserRound } from 'lucide-react';
import useAppStore, { isDemo } from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import useCartStore, { countItems } from '../store/useCartStore';
import SearchSuggestions from './SearchSuggestions';

const DESKS = { admin: ['Admin desk', '/admin'], seller: ['Seller desk', '/seller'], captain: ['Captain desk', '/captain-dashboard'], user: ['Sell or take jobs', '/partner'] };

function AccountMenu({ user }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useGo();
  const { pathname } = useLocation();
  const [openedAt, setOpenedAt] = useState(pathname);
  if (open && openedAt !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !box.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const signOut = async () => {
    await useAuthStore.getState().signOut();
    navigate('/');
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="flex h-11 items-center gap-1.5 rounded-[10px] px-2.5 font-semibold hover:bg-haze"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => {
          setOpenedAt(pathname);
          setOpen(!open);
        }}
      >
        <UserRound size={21} aria-hidden="true" />
        <span className="hidden max-w-32 truncate sm:inline">{user.name.split(' ')[0]}</span>
        <span className="sr-only sm:hidden">Your account</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div id="account-menu" className="block-card absolute right-0 top-13 z-40 w-64 p-2">
          <p className="truncate px-3 pb-2 pt-1 text-soft">{user.email}</p>
          <ul>
            {[DESKS[user.role], ['Orders and bookings', '/orders'], ['Your activity', '/consumer-hub'], ['Saved items', '/wishlist'], ['Profile and password', '/profile']].map(([name, to]) => (
              <li key={to}><Link to={to} className="block rounded-[8px] px-3 py-2 font-semibold hover:bg-haze">{name}</Link></li>
            ))}
            <li className="mt-1 border-t pt-1">
              <button type="button" onClick={signOut} className="w-full rounded-[8px] px-3 py-2 text-left font-semibold hover:bg-haze">Sign out</button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { user, ready } = useAuthStore();
  const { theme, toggleTheme } = useAppStore();
  const demo = useAppStore(isDemo);
  const count = useCartStore(countItems);
  const location = useLocation();
  const dark = theme === 'dark';
  const moving = useNavigation().state !== 'idle';

  return (
    <header className="keep-header sticky top-0 z-30 border-b bg-paper">
      {moving && <span className="page-loading" aria-hidden="true" />}
      <div className="wrap flex flex-wrap items-center gap-x-2 gap-y-2 py-2.5 sm:gap-x-3 lg:flex-nowrap lg:gap-x-6">
        <Link to="/" className="flex items-center gap-1.5 font-display text-[1.05rem] leading-none sm:gap-2 sm:text-[1.5rem]">
          <span className="grid size-8 grid-cols-2 sm:size-9 gap-[3px] rounded-[9px] bg-ink p-[7px]" aria-hidden="true">
            <span className="rounded-[2px] bg-taxi" /><span className="rounded-[2px] bg-[#8cc4c2]" /><span className="rounded-[2px] bg-[#e3a497]" /><span className="rounded-[2px] bg-white" />
          </span>
          <span className="whitespace-nowrap max-[23.4rem]:sr-only">Amazon Clone</span>
        </Link>

        <div className="order-last w-full lg:order-none lg:w-auto lg:flex-1">
          <SearchSuggestions />
        </div>

        <nav className="ml-auto flex items-center gap-0.5" aria-label="Your things">
          <button type="button" onClick={toggleTheme} className="grid size-10 place-items-center rounded-[10px] hover:bg-haze sm:size-11" aria-label={dark ? 'Switch to day' : 'Switch to night'}>
            {dark ? <Sun size={21} aria-hidden="true" /> : <Moon size={21} aria-hidden="true" />}
          </button>
          <Link to="/wishlist" className="hidden size-11 place-items-center rounded-[10px] hover:bg-haze sm:grid" aria-label="Saved items"><Heart size={21} aria-hidden="true" /></Link>
          <Link to="/cart" className="relative grid size-10 place-items-center rounded-[10px] hover:bg-haze sm:size-11" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
            <ShoppingCart size={21} aria-hidden="true" />
            {count > 0 && <span key={count} className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-[6px] bg-taxi px-1 text-sm font-bold leading-none text-[#12263a]">{count > 99 ? '99+' : count}</span>}
          </Link>
          {user ? (
            <AccountMenu user={user} />
          ) : (
            ready && !demo && <Link to="/login" state={{ from: location.pathname }} className="btn btn-primary btn-small ml-1 sm:ml-1.5">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
