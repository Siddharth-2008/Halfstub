import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { calcTotals, confirmBooking, findHold, releaseHold } from '../core/services/booking';
import { now, store } from '../core/services/storage';
import type { Hold } from '../core/types/domain';
import { formatDate, formatTime, inr, plural } from '../core/utils';
import { useAnnounce } from '../context/AnnounceContext';
import { useCountdown } from '../hooks/useCountdown';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { EmptyPanel } from '../components/common/States';

const backLink = (hold: Hold): string => (hold.showId.startsWith('ga~') ? `/events/${encodeURIComponent(hold.showId.slice(3))}` : `/seats/${encodeURIComponent(hold.showId)}`);
const clock = (ms: number): string => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function CheckoutPage() {
  const { holdId = '' } = useParams();
  useDocumentTitle('Checkout');
  const hold = findHold(holdId);                                   // read once per visit; the hold is stored in localStorage
  if (!hold) return <div className="wrap"><EmptyPanel title="Nothing to check out" text="Your hold was not found. It may have been completed, cancelled or have expired."><Link className="btn" to="/movies">Browse movies</Link><Link className="btn btn--ghost" to="/events">Browse events</Link></EmptyPanel></div>;
  return <Checkout hold={hold} />;
}

/** Announce the one-minute warning once. */
function useWarn(active: boolean, announce: (m: string) => void): void {
  const said = useRef(false);
  useEffect(() => { if (active && !said.current) { said.current = true; announce('One minute left to complete your booking.'); } }, [active, announce]);
}

function Checkout({ hold }: { hold: Hold }) {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const [expired, setExpired] = useState(() => hold.expiresAt <= now());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [method, setMethod] = useState('upi');
  const [errors, setErrors] = useState({ name: '', email: '', form: '' });
  const total = hold.expiresAt - hold.createdAt;
  const totals = calcTotals(hold.lines);

  const left = useCountdown(hold.expiresAt, () => { releaseHold(hold.id); setExpired(true); announce('Your hold has expired. The seats were released.'); });
  const low = left <= 60_000;
  useWarn(low && !expired, announce);

  if (expired) return (
    <div className="wrap"><div className="state state--expired" role="alert">
      <h1>Your hold has expired</h1><p>{hold.seatIds.length ? 'The seats were released so other people can book them. Your choice is saved, so you can pick them again in one step.' : 'The tickets were released. You can choose them again.'}</p>
      <div className="state__actions"><Link className="btn btn--primary" to={backLink(hold)}>{hold.seatIds.length ? 'Choose seats again' : 'Choose tickets again'}</Link><Link className="btn btn--ghost" to="/">Back to home</Link></div>
    </div></div>
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const nameOk = name.trim().length >= 2, emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setErrors({ name: nameOk ? '' : 'Enter your name (at least 2 characters).', email: emailOk ? '' : 'Enter a valid email address, such as name@example.com.', form: '' });
    if (!nameOk || !emailOk) { document.getElementById(nameOk ? 'c-email' : 'c-name')?.focus(); return; }
    const result = confirmBooking(hold, { name: name.trim(), email: email.trim() }, method, now());
    if (!result.ok) { setErrors((old) => ({ ...old, form: result.error })); if (hold.expiresAt <= now()) setExpired(true); return; }
    store.remove(`selection.${hold.showId}`);
    navigate(`/confirmation/${encodeURIComponent(result.value.ref)}`);
  };
  const cancel = () => { releaseHold(hold.id); navigate(backLink(hold)); };
  const items = hold.seatIds.length ? `Seats ${hold.seatIds.join(', ')}` : plural(hold.lines.reduce((n, l) => n + l.qty, 0), 'ticket');

  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Checkout</h1><p>Review your order and confirm. Payment is simulated.</p></div></div>
      <div className="wrap checkout">
        <div className="checkout__main">
          <div className={`timer${low ? ' timer--low' : ''}`} role="timer" aria-label="Time left to complete this booking">
            <p className="timer__label">Seats held for you</p><span className="timer__time">{clock(left)}</span>
            <div className="timer__bar" aria-hidden="true"><span className="timer__fill" style={{ '--left': String(Math.max(0, left / total)) } as CSSProperties} /></div>
            <p className="timer__note">When the time runs out the seats are released.</p>
          </div>
          <form className="checkout-form" noValidate onSubmit={submit}>
            <h2>Your details</h2>
            <div className="field"><label htmlFor="c-name">Name on the tickets</label><input id="c-name" type="text" autoComplete="name" required value={name} aria-invalid={errors.name ? true : undefined} aria-describedby="c-name-err" onChange={(e) => setName(e.target.value)} /><p id="c-name-err" className="field-error">{errors.name}</p></div>
            <div className="field"><label htmlFor="c-email">Email address</label><input id="c-email" type="email" autoComplete="email" required value={email} aria-invalid={errors.email ? true : undefined} aria-describedby="c-email-err" onChange={(e) => setEmail(e.target.value)} /><p id="c-email-err" className="field-error">{errors.email}</p></div>
            <fieldset className="method"><legend>Payment method</legend>
              {([['upi', 'UPI (simulated)'], ['card', 'Card (simulated)'], ['netbanking', 'Net banking (simulated)']] as const).map(([v, t]) => (
                <label className="method__item" key={v}><input type="radio" name="method" value={v} checked={method === v} onChange={() => setMethod(v)} /><span>{t}</span></label>))}
              <p className="help">No money moves. Halfstub is a student project with no payment gateway, so no card or bank details are asked for.</p></fieldset>
            <p className="form-error" role="alert">{errors.form}</p>
            <div className="checkout-form__actions"><button type="submit" className="btn btn--primary">Confirm booking, {inr(totals.total)}</button><button type="button" className="btn btn--ghost" id="cancel" onClick={cancel}>Cancel and release seats</button></div>
          </form>
        </div>
        <aside className="order" aria-labelledby="order-title">
          <h2 id="order-title">Your order</h2>
          {hold.snapshot.image ? <img className="order__image" src={hold.snapshot.image} alt={hold.snapshot.imageAlt} width={120} height={180} /> : null}
          <p className="order__title">{hold.snapshot.title}</p>
          <p className="order__meta">{hold.snapshot.venueName}, {hold.snapshot.city}</p><p className="order__meta">{formatDate(hold.snapshot.startsAt)}, {formatTime(hold.snapshot.startsAt)}, {hold.snapshot.screenLabel}</p>
          <p className="order__items">{items}</p>
          <dl className="summary__lines">
            {hold.lines.flatMap((l) => [<dt key={`${l.label}-t`}>{l.label}, {l.qty} x {inr(l.unitPrice)}</dt>, <dd key={`${l.label}-d`}>{inr(l.qty * l.unitPrice)}</dd>])}
            <dt>Booking fee (fictional)</dt><dd>{inr(totals.fee)}</dd><dt className="summary__total">Total</dt><dd className="summary__total">{inr(totals.total)}</dd>
          </dl>
          <Link className="link-button" to={backLink(hold)}>{hold.seatIds.length ? 'Change seats' : 'Change tickets'}</Link>
        </aside>
      </div>
    </>
  );
}
