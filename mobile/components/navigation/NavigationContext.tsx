import { createContext, useContext } from 'react';

export interface NavigationContextType {
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  isWideScreen: boolean;
}

export const NavigationContext = createContext<NavigationContextType>({
  isDrawerOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  toggleDrawer: () => {},
  isWideScreen: false,
});

export const useLiruneNavigation = () => useContext(NavigationContext);

export function isNavRouteActive(route: string, pathname: string): boolean {
  const cleanPath = (pathname || '').replace(/\/$/, '') || '/';

  if (route === '/' || route === '/index') {
    return cleanPath === '/' || cleanPath === '/(tabs)' || cleanPath === '/(tabs)/index';
  }

  const segment = route.replace(/^\//, '');
  return (
    cleanPath === `/${segment}` ||
    cleanPath === `/(tabs)/${segment}` ||
    cleanPath.startsWith(`/${segment}/`) ||
    cleanPath.startsWith(`/(tabs)/${segment}/`)
  );
}
