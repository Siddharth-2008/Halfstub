import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../../core/types/domain';
import { useApp } from '../../context/AppContext';

interface Props { role: UserRole; children: ReactNode }

/**
 * Route guard. It runs BEFORE the page renders, so a customer who types /admin into the address bar
 * is redirected to the home page instead of seeing the admin screen for a moment.
 *
 * This controls what the interface shows. It is NOT security: anyone can change the role stored in
 * their own browser. Real access control needs a server that checks every request.
 */
export function RequireRole({ role, children }: Props) {
  const { role: current } = useApp();
  const location = useLocation();
  if (current !== role) return <Navigate to="/" replace state={{ from: location.pathname, needed: role }} />;
  return <>{children}</>;
}
