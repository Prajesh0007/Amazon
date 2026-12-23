import { useCallback } from 'react';
import { Link as RouterLink, NavLink as RouterNavLink, useNavigate } from 'react-router-dom';

/** Links that turn the page in 3D. Browsers without page transitions just open it. */
export const Link = (props) => <RouterLink viewTransition {...props} />;
export const NavLink = (props) => <RouterNavLink viewTransition {...props} />;

/** The same for places the app goes by itself, such as after an order. */
// eslint-disable-next-line react-refresh/only-export-components
export function useGo() {
  const navigate = useNavigate();
  return useCallback((to, options) => navigate(to, { viewTransition: true, ...options }), [navigate]);
}
