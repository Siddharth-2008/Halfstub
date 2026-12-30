// QR codes. The maths of QR encoding is done by the small, MIT-licensed "qrcode-generator" library (installed with npm).
// This file only asks it for the grid of dark and light squares ("modules"); drawing them is done in ui/qr.ts.
import qrcode from 'qrcode-generator';

/** Encode text as a QR code and return a square grid: true = dark module, false = light module. */
export function makeQrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M' as const);          // type 0 = pick the smallest size that fits; 'M' = medium error correction
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => qr.isDark(row, col)));
}
