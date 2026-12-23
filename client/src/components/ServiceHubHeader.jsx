import { NavLink } from './Link';
import { SERVICES } from '../lib/services';

/** The way between the seven sites. The same places as the buildings in the 3D town. */
export default function ServiceHubHeader() {
  return (
    <nav aria-label="Sites in this town" className="keep-sites relative z-[2] border-b bg-paper">
      <ul className="wrap scroll-row !gap-1 !py-0">
        {SERVICES.map(({ id, name, path, icon: Icon }) => (
          <li key={id} data-hue={id}>
            <NavLink
              to={path}
              className={({ isActive }) =>
                `relative flex min-h-13 items-center gap-2 px-3.5 font-semibold transition-colors ${isActive ? 'text-hue' : 'hover:text-hue'}`
              }
            >
              {({ isActive }) => <><Icon size={20} strokeWidth={1.75} className="text-hue" aria-hidden="true" />{name}{isActive && <span className="site-mark absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-hue" aria-hidden="true" />}</>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
