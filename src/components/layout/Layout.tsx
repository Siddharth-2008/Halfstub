import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { Header } from './Header';
import { Footer } from './Footer';

/** The frame around every page: skip link, header, the page itself (<Outlet />), footer. */
export function Layout() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // After navigating to a new page, start at the top and move keyboard/screen-reader focus to the page content.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1}><ErrorBoundary key={pathname}><Outlet /></ErrorBoundary></main>
      <Footer />
    </>
  );
}
