import { useState, type FormEvent } from 'react';
import { MAX_SEATS } from '../../core/services/booking';
import { explainNoResult, suggestSeats, type SeatPrefs, type Suggestion } from '../../core/services/recommend';
import type { SeatFocus } from '../../core/types/domain';
import { inr, plural } from '../../core/utils';
import { useSeats } from '../../context/SeatContext';
import { Stepper } from '../common/Stepper';

/** "where" for a group in one row: "Row E, seats 5–6". */
function where(ids: readonly string[]): string {
  const rows = new Set(ids.map((id) => id.charAt(0)));
  if (rows.size !== 1) return ids.join(', ');
  const nums = ids.map((id) => Number(id.slice(1)));
  return ids.length === 1 ? `Row ${[...rows][0]}, seat ${nums[0]}` : `Row ${[...rows][0]}, seats ${Math.min(...nums)}–${Math.max(...nums)}`;
}

/** The rule-based seat finder. It is not AI: a few scoring rules (centre, distance back, together, budget) and a plain-English reason for each result. */
export function SeatFinder() {
  const api = useSeats();
  const prices = [...new Set(Object.values(api.layout.categories).map((c) => c.price + api.show.surcharge))].sort((a, b) => a - b);
  const [count, setCount] = useState(2);
  const [focus, setFocus] = useState<SeatFocus>('balanced');
  const [budget, setBudget] = useState('');
  const [together, setTogether] = useState(true);
  const [results, setResults] = useState<{ prefs: SeatPrefs; list: Suggestion[] } | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const prefs: SeatPrefs = { count, focus, together, ...(budget ? { maxPrice: Number(budget) } : {}) };
    const list = suggestSeats(api.views, prefs, 3);
    setResults({ prefs, list });
    api.setHighlight(list[0]?.seatIds ?? []);
    const first = list[0];
    api.say(first ? `${plural(list.length, 'suggestion')} found. Best match: ${first.seatIds.join(', ')}. ${first.summary}` : explainNoResult(prefs));
    if (first) api.setCursor(first.seatIds[0] ?? api.cursor);
  };

  return (
    <section className="finder" aria-labelledby="finder-title">
      <h2 id="finder-title">Find the best seats</h2>
      <p className="finder__lead">Tell us how many seats you need. We will suggest free seats and explain why.</p>
      <form className="finder__form" onSubmit={submit}>
        <div className="field"><label htmlFor="find-count">Seats needed</label><Stepper id="find-count" label="seats needed" value={count} min={1} max={MAX_SEATS} onChange={setCount} /></div>
        <div className="field"><label htmlFor="find-focus">Where to sit</label>
          <select id="find-focus" value={focus} onChange={(e) => setFocus(e.target.value as SeatFocus)}><option value="balanced">Best view</option><option value="centre">Centre of the hall</option><option value="front">Close to the screen</option><option value="back">Further back</option></select></div>
        <div className="field"><label htmlFor="find-budget">Budget</label>
          <select id="find-budget" value={budget} onChange={(e) => setBudget(e.target.value)}><option value="">Any price</option>{prices.map((p) => <option key={p} value={p}>Up to {inr(p)} per seat</option>)}</select></div>
        <div className="field field--check"><input id="find-together" type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} /><label htmlFor="find-together">Seats together</label></div>
        <button type="submit" className="btn btn--primary">Find seats</button>
      </form>
      <div className="suggestions" aria-live="polite">
        {results && results.list.length === 0 ? <p className="finder__none">{explainNoResult(results.prefs)}</p> : null}
        {results && results.list.length > 0 ? (
          <ol className="suggestion-list">
            {results.list.map((s, i) => (
              <li className="suggestion" key={s.seatIds.join()} onMouseEnter={() => api.setHighlight(s.seatIds)} onFocus={() => api.setHighlight(s.seatIds)}>
                <div>
                  <h3>{i === 0 ? 'Best match' : `Option ${i + 1}`}: {where(s.seatIds)}</h3><p className="suggestion__summary">{s.summary}</p>
                  <details className="suggestion__why"><summary>Why these seats?</summary><ul className="suggestion__reasons">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul></details>
                </div>
                <div className="suggestion__side"><p className="suggestion__price">{inr(s.total)}</p><button type="button" className="btn btn--small" onClick={() => { api.applySuggestion(s.seatIds); setResults(null); }}>Select these seats</button></div>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}
