import { useMemo } from 'react';
import { makeQrMatrix } from '../../core/services/qr';

/** A real QR code drawn as one SVG path. `useMemo` means the matrix is computed again only when the text changes. */
export function QrCode({ payload, label, className = 'qr' }: { payload: string; label: string; className?: string }) {
  const { size, d } = useMemo(() => {
    const matrix = makeQrMatrix(payload), quiet = 3;
    let path = '';
    matrix.forEach((row, r) => row.forEach((dark, c) => { if (dark) path += `M${c + quiet} ${r + quiet}h1v1h-1z`; }));
    return { size: matrix.length + quiet * 2, d: path };
  }, [payload]);
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" data-payload={payload}>
      <rect width={size} height={size} fill="#ffffff" /><path d={d} fill="#1D1214" />
    </svg>
  );
}
