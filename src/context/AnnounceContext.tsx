import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** Lets any component speak to screen-reader users: announce("Seat F6 selected"). One polite live region serves the whole app. */
const AnnounceContext = createContext<(message: string) => void>(() => undefined);
export const useAnnounce = () => useContext(AnnounceContext);

export function AnnounceProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const announce = useCallback((text: string) => {
    setMessage('');                                  // clearing first makes the same message announce again
    window.setTimeout(() => setMessage(text), 30);
  }, []);
  const value = useMemo(() => announce, [announce]);
  return (
    <AnnounceContext.Provider value={value}>
      {children}
      <div id="live-region" className="vh" role="status" aria-live="polite">{message}</div>
    </AnnounceContext.Provider>
  );
}
