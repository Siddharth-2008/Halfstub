import type { ReactNode } from 'react';
import type { UserRole } from '../core/types/domain';
import { useApp } from '../context/AppContext';

/** Demonstration roles are NOT security: anyone can switch role in one click, and real access control needs a server. */
export function RoleGate({ role, children }: { role: UserRole; children: ReactNode }) {
  const { role: current, setRole } = useApp();
  if (current === role) return <>{children}</>;
  return (
    <div className="wrap"><div className="state">
      <h1>{role === 'admin' ? 'Admin console' : 'Organizer dashboard'}</h1>
      <p>This page is part of the {role} demonstration role. There is no real sign-in in Halfstub: switching roles is a demonstration control, not security.</p>
      <button type="button" className="btn btn--primary" onClick={() => setRole(role)}>Switch to the {role} demo view</button>
    </div></div>
  );
}
