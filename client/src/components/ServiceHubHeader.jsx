import { NavLink } from 'react-router-dom';
import { SERVICES } from '../lib/services';

/** The way between the seven sites. The same places as the buildings in the 3D town. */
export default function ServiceHubHeader() {
  return (
    <nav aria-label="Sites in this town" className="border-b-[1.5px] bg-paper">
      <ul className="wrap scroll-row !gap-1 !py-1.5">
        {SERVICES.map(({ id, name, path, icon: Icon }) => (
          <li key={id} data-hue={id}>
            <NavLink
              to={path}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-2 rounded-[10px] px-3.5 font-semibold ${isActive ? 'bg-hue text-paper' : 'hover:bg-haze'}`
              }
            >
              {({ isActive }) => <><Icon size={20} className={isActive ? '' : 'text-hue'} aria-hidden="true" />{name}</>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
