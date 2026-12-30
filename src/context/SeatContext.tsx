import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { BookingSnapshot, PriceLine, Seat, SeatLayout, SeatView, Showtime, Totals } from '../core/types/domain';
import { placeSeats, type HallShape } from '../core/hall';
import { buildSeats, isSelectable, seatLabel, simulatedAvailability, toViews } from '../core/services/seatmap';
import { MAX_SEATS, bookedSeatIds, calcTotals, createHold, heldByOthers, myLiveHold, seatLines } from '../core/services/booking';
import { suggestSeats } from '../core/services/recommend';
import { now, store } from '../core/services/storage';
import { inr, plural } from '../core/utils';
import { useAnnounce } from './AnnounceContext';
import { useStorageVersion } from '../hooks/useStorageVersion';
import { useStoredState } from '../hooks/useStoredState';
import { useWebGL } from '../hooks/useEnvironment';

export type ViewMode = '2d' | '3d';

/* ---------------- the reducer: every change to the selection goes through one pure function ---------------- */
interface SelectionState { selected: ReadonlySet<string>; cursor: string; hover: string | null; highlight: ReadonlySet<string> }
type Action =
  | { type: 'toggle'; id: string } | { type: 'remove'; id: string } | { type: 'set'; ids: readonly string[] } | { type: 'clear' }
  | { type: 'cursor'; id: string } | { type: 'hover'; id: string | null } | { type: 'highlight'; ids: readonly string[] }
  | { type: 'drop'; ids: readonly string[] };                  // seats that stopped being available (for example taken in another tab)

function reduce(state: SelectionState, action: Action): SelectionState {
  switch (action.type) {
    case 'toggle': { const next = new Set(state.selected); if (next.has(action.id)) next.delete(action.id); else next.add(action.id); return { ...state, selected: next, cursor: action.id }; }
    case 'remove': { const next = new Set(state.selected); next.delete(action.id); return { ...state, selected: next }; }
    case 'set': return { ...state, selected: new Set(action.ids.slice(0, MAX_SEATS)), highlight: new Set(), cursor: action.ids[0] ?? state.cursor };
    case 'clear': return { ...state, selected: new Set() };
    case 'cursor': return { ...state, cursor: action.id };
    case 'hover': return state.hover === action.id ? state : { ...state, hover: action.id };
    case 'highlight': return { ...state, highlight: new Set(action.ids) };
    case 'drop': { const next = new Set(state.selected); action.ids.forEach((id) => next.delete(id)); return { ...state, selected: next }; }
  }
}

/* ---------------- what components can use ---------------- */
export interface SeatApi {
  show: Showtime; layout: SeatLayout; title: string; venueName: string; backHref: string;
  seats: Seat[][]; views: SeatView[][]; viewById: ReadonlyMap<string, SeatView>; hall: HallShape; tiers: Readonly<Record<string, number>>;
  selected: ReadonlySet<string>; chosen: Seat[]; lines: PriceLine[]; totals: Totals;
  cursor: string; hover: string | null; highlight: ReadonlySet<string>; message: string;
  mode: ViewMode; canUse3D: boolean;
  toggle: (id: string) => void; remove: (id: string) => void; clear: () => void; setCursor: (id: string) => void; setHover: (id: string | null) => void;
  setHighlight: (ids: readonly string[]) => void; applySuggestion: (ids: readonly string[]) => void; setMode: (mode: ViewMode) => void; checkout: () => void;
  say: (message: string) => void;
}

const SeatContext = createContext<SeatApi | null>(null);
export function useSeats(): SeatApi {
  const api = useContext(SeatContext);
  if (!api) throw new Error('useSeats must be used inside <SeatProvider>');
  return api;
}

export const STATUS_TEXT: Record<SeatView['status'], string> = { available: 'available', selected: 'selected', booked: 'booked', held: 'held in another tab', unavailable: 'not available' };

interface Props { show: Showtime; layout: SeatLayout; title: string; venueName: string; backHref: string; snapshot: BookingSnapshot; children: ReactNode }

export function SeatProvider({ show, layout, title, venueName, backHref, snapshot, children }: Props) {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const selectionKey = `selection.${show.id}`;

  // Static facts about this hall and show: computed once.
  const seats = useMemo(() => buildSeats(layout, show), [layout, show]);
  const hall = useMemo(() => placeSeats(seats, layout), [seats, layout]);
  const simulated = useMemo(() => simulatedAvailability(show, layout, seats), [show, layout, seats]);
  const tiers = useMemo(() => Object.fromEntries(Object.entries(layout.categories).sort((a, b) => a[1].price - b[1].price).map(([id], i) => [id, i + 1])), [layout]);

  // Facts that other tabs can change: recomputed when the browser tells us localStorage changed (and every few seconds, so expired holds free their seats).
  const [version, bump] = useStorageVersion(['holds', 'bookings']);
  useEffect(() => { const id = window.setInterval(bump, 5000); return () => window.clearInterval(id); }, [bump]);
  const external = useMemo(
    () => ({ booked: new Set([...simulated.booked, ...bookedSeatIds(show.id)]), held: heldByOthers(show.id, now()) }),
    [simulated, show.id, version],                                // eslint-disable-line react-hooks/exhaustive-deps
  );

  // The selection: restored from an active hold, or from what this browser remembered, and kept only if those seats are still free.
  const [state, dispatch] = useReducer(reduce, undefined, (): SelectionState => {
    const mine = myLiveHold(show.id, now());
    const saved = mine ? mine.seatIds : store.get<string[]>(selectionKey, [], (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string'));
    const grid = toViews(seats, { booked: external.booked, blocked: simulated.blocked, held: external.held, selected: new Set() });
    const keep = grid.flat().filter((s) => isSelectable(s) && saved.includes(s.id)).map((s) => s.id).slice(0, MAX_SEATS);
    const start = keep[0] ?? suggestSeats(grid, { count: 1, focus: 'balanced', together: false })[0]?.seatIds[0] ?? (seats[0]?.[0] as Seat).id;
    return { selected: new Set(keep), cursor: start, hover: null, highlight: new Set() };
  });

  const views = useMemo(() => toViews(seats, { booked: external.booked, blocked: simulated.blocked, held: external.held, selected: state.selected }), [seats, external, simulated, state.selected]);
  const viewById = useMemo(() => new Map(views.flat().map((v) => [v.id, v])), [views]);
  const chosen = useMemo(() => [...state.selected].map((id) => viewById.get(id)).filter((s): s is SeatView => s !== undefined).sort((a, b) => a.rowIndex - b.rowIndex || a.number - b.number), [state.selected, viewById]);
  const lines = useMemo(() => seatLines(chosen), [chosen]);
  const totals = useMemo(() => calcTotals(lines), [lines]);

  // Remember the selection after every change.
  useEffect(() => { store.set(selectionKey, [...state.selected]); }, [state.selected, selectionKey]);

  // A seat you chose was taken elsewhere: drop it and say so.
  const [message, setMessage] = useState('');
  const say = useCallback((text: string) => { setMessage(text); announce(text); }, [announce]);
  useEffect(() => {
    const lost = [...state.selected].filter((id) => viewById.get(id)?.status !== 'selected');
    if (lost.length) { dispatch({ type: 'drop', ids: lost }); say(`${lost.join(', ')} ${lost.length === 1 ? 'was' : 'were'} just taken in another tab and removed from your selection.`); }
  }, [state.selected, viewById, say]);

  // 2D or 3D? Remembered between visits. Without WebGL only 2D is possible.
  const canUse3D = useWebGL();
  const [stored, setStored] = useStoredState<ViewMode>('seatView', '3d', (v): v is ViewMode => v === '2d' || v === '3d');
  const mode: ViewMode = canUse3D ? stored : '2d';

  const stateRef = useRef(state);
  stateRef.current = state;

  const toggle = useCallback((id: string) => {
    const view = viewById.get(id);
    if (!view) return;
    dispatch({ type: 'cursor', id });
    if (view.status === 'booked' || view.status === 'held' || view.status === 'unavailable') { say(`${seatLabel(view)} is ${STATUS_TEXT[view.status]}. Please pick another seat.`); return; }
    const has = stateRef.current.selected.has(id);
    if (!has && stateRef.current.selected.size >= MAX_SEATS) { say(`You can choose at most ${MAX_SEATS} seats in one booking.`); return; }
    dispatch({ type: 'toggle', id });
    const after = [...stateRef.current.selected].filter((x) => x !== id).concat(has ? [] : [id]).map((x) => viewById.get(x)).filter((s): s is SeatView => s !== undefined);
    say(`${seatLabel(view)} ${has ? 'removed' : 'selected'}. ${after.length === 0 ? 'No seats chosen.' : `${plural(after.length, 'seat')}, ${inr(calcTotals(seatLines(after)).total)} with the booking fee.`}`);
  }, [viewById, say]);

  const api: SeatApi = {
    show, layout, title, venueName, backHref, seats, views, viewById, hall, tiers,
    selected: state.selected, chosen, lines, totals, cursor: state.cursor, hover: state.hover, highlight: state.highlight, message, mode, canUse3D,
    toggle,
    remove: (id) => { dispatch({ type: 'remove', id }); say(`Seat ${id} removed. ${plural(Math.max(0, state.selected.size - 1), 'seat')} chosen.`); },
    clear: () => { dispatch({ type: 'clear' }); say('Selection cleared.'); },
    setCursor: (id) => dispatch({ type: 'cursor', id }),
    setHover: (id) => dispatch({ type: 'hover', id }),
    setHighlight: (ids) => dispatch({ type: 'highlight', ids }),
    applySuggestion: (ids) => { dispatch({ type: 'set', ids }); say(`Selected ${ids.join(', ')}.`); },
    setMode: setStored, say,
    checkout: () => {
      if (chosen.length === 0) return;
      const hold = createHold({ showId: show.id, seatIds: chosen.map((s) => s.id), lines, snapshot }, now());
      navigate(`/checkout/${encodeURIComponent(hold.id)}`);
    },
  };
  return <SeatContext.Provider value={api}>{children}</SeatContext.Provider>;
}
