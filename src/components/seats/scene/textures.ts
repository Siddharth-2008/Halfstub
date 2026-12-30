import { CanvasTexture, SRGBColorSpace } from 'three';

// All textures are drawn on small canvases in code, so the 3D scene needs no image files and no network requests.
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  return [c, g];
}
const finish = (c: HTMLCanvasElement): CanvasTexture => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; };

/** What the screen shows while you choose your seat: a soft projected glow, the film title, and a "screen" caption. */
export function screenTexture(title: string, caption: string): CanvasTexture {
  const [c, g] = canvas(1024, 460);
  const bg = g.createRadialGradient(512, 230, 40, 512, 230, 620);
  bg.addColorStop(0, '#3a5373'); bg.addColorStop(0.55, '#1c2c44'); bg.addColorStop(1, '#0a121e');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 460);
  g.fillStyle = 'rgba(255,255,255,0.06)'; for (let y = 0; y < 460; y += 4) g.fillRect(0, y, 1024, 1);          // faint scan lines
  g.textAlign = 'center'; g.fillStyle = '#f4efe4';
  let size = 84; g.font = `800 ${size}px Anybody, Arial Narrow, Arial, sans-serif`;
  while (g.measureText(title).width > 900 && size > 30) { size -= 4; g.font = `800 ${size}px Anybody, Arial Narrow, Arial, sans-serif`; }
  g.fillText(title, 512, 235);
  g.font = '700 30px Hanken Grotesk, Arial, sans-serif'; g.fillStyle = 'rgba(244,239,228,0.7)'; g.fillText(caption.toUpperCase(), 512, 300);
  return finish(c);
}

/** A soft white-to-clear glow, used behind the screen. */
export function glowTexture(): CanvasTexture {
  const [c, g] = canvas(256, 256);
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(190,215,255,0.9)'); r.addColorStop(0.45, 'rgba(110,150,220,0.35)'); r.addColorStop(1, 'rgba(60,90,160,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return finish(c);
}

/** The international wheelchair symbol on a blue disc, for wheelchair spaces. */
export function wheelchairTexture(): CanvasTexture {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#1f5f99'; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(58, 30, 8, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(58, 44); g.lineTo(58, 74); g.lineTo(82, 74); g.lineTo(92, 98); g.moveTo(58, 58); g.lineTo(80, 58); g.stroke();
  g.beginPath(); g.arc(52, 82, 22, 0.5 * Math.PI, 1.55 * Math.PI); g.stroke();
  return finish(c);
}
