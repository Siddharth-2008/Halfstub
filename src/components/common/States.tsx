import type { ReactNode } from 'react';
import { DataLoadError } from '../../core/services/api';
import type { Catalog } from '../../core/services/catalog';
import { useApp } from '../../context/AppContext';

export function LoadingPanel({ text = 'Loading…' }: { text?: string }) {
  return <div className="wrap state state--loading" role="status"><span className="spinner" aria-hidden="true" /><span>{text}</span></div>;
}

export function EmptyPanel({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="state state--empty"><h3>{title}</h3><p>{text}</p>{children ? <div className="state__actions">{children}</div> : null}</div>;
}

const HELP: Record<string, string> = {
  network: 'The data files could not be requested. Halfstub must be opened through a web server (npm run dev), not by double-clicking the file.',
  http: 'A data file could not be found or the server refused the request.',
  parse: 'A data file is not valid JSON, so it could not be read.',
  shape: 'The data files loaded, but their contents are not in the expected format.',
  empty: 'There is nothing in the catalogue yet.',
  other: 'Please try again.',
};

export function ErrorPanel({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const kind = error instanceof DataLoadError ? error.kind : 'other';
  return (
    <div className="wrap"><div className="state state--error" role="alert">
      <h2>We could not load this page</h2><p>{HELP[kind] ?? HELP['other']}</p><p className="state__detail">{error.message}</p>
      {onRetry ? <button type="button" className="btn" onClick={onRetry}>Try again</button> : null}
    </div></div>
  );
}

/** Shows a spinner while the data loads and an error panel if it fails; otherwise gives the loaded catalogue to its child function. */
export function CatalogGate({ children }: { children: (catalog: Catalog) => ReactNode }) {
  const { load, reload } = useApp();
  if (load.status === 'loading') return <LoadingPanel />;
  if (load.status === 'error') return <ErrorPanel error={load.error} onRetry={reload} />;
  return <>{children(load.catalog)}</>;
}
