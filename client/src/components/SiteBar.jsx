import { useNavigation } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import useAppStore from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import LanguagePicker from './LanguagePicker';
import { Link, useGo } from './Link';
import { ThemeButton } from './Navbar';
import Updates from './Updates';

/** The top of a site that is not for customers: its name, who is signed in, and the way out. */
export default function SiteBar({ site }) {
  const { user, ready } = useAuthStore();
  const dark = useAppStore((state) => state.theme === 'dark');
  const navigate = useGo();
  const moving = useNavigation().state !== 'idle';
  const signOut = async () => { await useAuthStore.getState().signOut(); navigate(site.join ? site.home : '/'); };
  return (
    <header className="keep-header sticky top-0 z-30 border-b bg-paper">
      {moving && <span className="page-loading" aria-hidden="true" />}
      <div className="wrap flex items-center gap-2 py-2.5">
        <Link to={site.home} className="mr-auto flex min-w-0 items-center gap-2.5 font-display text-xl leading-none sm:text-2xl">
          <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-hue text-paper" aria-hidden="true">{site.name.split(' ')[1][0]}</span><span className="truncate">{site.name}</span>
        </Link>
        <LanguagePicker />
        <ThemeButton dark={dark} className="grid size-10 place-items-center icon-key sm:size-11" />
        {user ? <><Updates /><span className="hidden max-w-32 truncate font-semibold sm:inline">{user.name.split(' ')[0]}</span><button type="button" className="grid size-10 place-items-center icon-key sm:size-11" aria-label="Sign out" onClick={signOut}><LogOut size={20} aria-hidden="true" /></button></>
          : ready && <Link to={`${site.home}/login`} className="btn btn-primary btn-small">Sign in</Link>}
      </div>
    </header>
  );
}
