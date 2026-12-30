// Small, pure helpers used across the app. "Pure" means: same input, same output, no side effects.
import type { City } from './types/domain.js';
import { CITIES } from './types/domain.js';

export const inr = (n: number): string => '₹' + n.toLocaleString('en-IN');
export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
export const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;

/* ----- dates: HALFSTUB shows everything in Indian Standard Time ----- */
const IST = 'Asia/Kolkata';
export const formatTime = (iso: string): string => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST });
export const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST });
export const formatDateLong = (iso: string): string => new Date(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: IST });
export const dateKey = (iso: string): string => new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);   // "2026-12-12" in IST
export const runtimeLabel = (mins: number): string => `${Math.floor(mins / 60)} h ${mins % 60} min`;

/* ----- seeded randomness: the same seed always gives the same "random" numbers ----- */
export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRandom(seed: number): () => number {       // returns a function: a closure that remembers `state`
  let state = seed >>> 0;
  return () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ----- generic helpers ----- */
export function groupBy<T, K extends string>(items: readonly T[], key: (item: T) => K): Record<K, T[]> {
  return items.reduce((acc, item) => { (acc[key(item)] ??= []).push(item); return acc; }, {} as Record<K, T[]>);
}
export const isCity = (v: unknown): v is City => typeof v === 'string' && (CITIES as readonly string[]).includes(v);
export const unique = <T>(items: readonly T[]): T[] => [...new Set(items)];
