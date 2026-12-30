import { useMemo } from 'react';
import type { Catalog } from '../core/services/catalog';
import { cancelBooking, readBookings } from '../core/services/booking';
import { readListings, setListingStatus } from '../core/services/listings';
import { store } from '../core/services/storage';
import { inr } from '../core/utils';
import { useAnnounce } from '../context/AnnounceContext';
import { useStorageVersion } from '../hooks/useStorageVersion';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { CatalogGate } from '../components/common/States';
import { RoleGate } from './RoleGate';

type UserStatus = 'active' | 'suspended';
export const AdminPage = () => <RoleGate role="admin"><CatalogGate>{(catalog) => <Admin catalog={catalog} />}</CatalogGate></RoleGate>;

function Admin({ catalog }: { catalog: Catalog }) {
  useDocumentTitle('Admin console');
  const announce = useAnnounce();
  const [version, bump] = useStorageVersion(['bookings', 'listings', 'userStatus']);
  const overrides = useMemo(() => store.get<Record<string, UserStatus>>('userStatus', {}, (v): v is Record<string, UserStatus> => typeof v === 'object' && v !== null), [version]);   // eslint-disable-line react-hooks/exhaustive-deps
  const listings = useMemo(() => readListings(), [version]);         // eslint-disable-line react-hooks/exhaustive-deps
  const bookings = useMemo(() => readBookings(), [version]);         // eslint-disable-line react-hooks/exhaustive-deps
  const pending = listings.filter((l) => l.status === 'pending');
  const act = (label: string, aria: string, run: () => void, danger = false) => <button type="button" className={`btn btn--small${danger ? ' btn--danger' : ' btn--ghost'}`} aria-label={aria} onClick={run}>{label}</button>;

  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Admin console</h1><p>Demonstration role. These controls change data stored in this browser only; a real console needs a server and real authentication.</p></div></div>
      <div className="wrap stack">
        <section className="panel" aria-labelledby="over-title"><h2 id="over-title">Overview</h2>
          <dl className="stats"><div className="stat"><dt>Users</dt><dd>{catalog.users.length}</dd></div><div className="stat"><dt>Listings waiting</dt><dd>{pending.length}</dd></div><div className="stat"><dt>Bookings on this device</dt><dd>{bookings.length}</dd></div></dl></section>
        <section className="panel" aria-labelledby="approve-title"><h2 id="approve-title">Listing approvals</h2>
          {pending.length ? <ul className="listing-list">{pending.map((l) => (
            <li key={l.id}><div><strong>{l.title}</strong><p>{l.organizer}, {l.city}, {l.date}, {inr(l.price)} x {l.quantity}</p></div>
              <div className="row-actions">{act('Approve', `Approve ${l.title}`, () => { setListingStatus(l.id, 'published'); bump(); announce(`${l.title} approved and published.`); })}{act('Reject', `Reject ${l.title}`, () => { setListingStatus(l.id, 'rejected'); bump(); announce(`${l.title} rejected.`); }, true)}</div></li>))}</ul>
            : <p>Nothing is waiting for review. Create a listing from the Organizer dashboard to see it here.</p>}</section>
        <section className="panel" aria-labelledby="users-title"><h2 id="users-title">User management</h2>
          <div className="table-scroll" role="region" aria-label="Users (fictional)" tabIndex={0}><table className="table"><caption>Users (fictional)</caption>
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>{catalog.users.map((u) => { const status = overrides[u.id] ?? u.status; const next: UserStatus = status === 'active' ? 'suspended' : 'active';
              return <tr key={u.id}><th scope="row">{u.name}</th><td>{u.email}</td><td>{u.role}</td><td><span className={`status status--${status}`}>{status}</span></td>
                <td>{u.role === 'admin' ? 'Cannot be changed' : act(status === 'active' ? 'Suspend' : 'Reinstate', `${status === 'active' ? 'Suspend' : 'Reinstate'} ${u.name}`, () => { store.set('userStatus', { ...overrides, [u.id]: next }); bump(); announce(`${u.name} is now ${next}.`); })}</td></tr>; })}</tbody></table></div></section>
        <section className="panel" aria-labelledby="bk-title"><h2 id="bk-title">Bookings made on this device</h2>
          {bookings.length ? <div className="table-scroll" role="region" aria-label="Bookings" tabIndex={0}><table className="table"><caption>Bookings</caption>
            <thead><tr><th scope="col">Reference</th><th scope="col">Title</th><th scope="col">Total</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>{bookings.map((b) => <tr key={b.ref}><th scope="row">{b.ref}</th><td>{b.snapshot.title}</td><td>{inr(b.totals.total)}</td><td><span className={`status status--${b.status}`}>{b.status}</span></td>
              <td>{b.status === 'confirmed' ? act('Cancel', `Cancel booking ${b.ref}`, () => { cancelBooking(b.ref); bump(); announce(`Booking ${b.ref} cancelled. The refund is simulated.`); }, true) : 'None'}</td></tr>)}</tbody></table></div> : <p>No bookings yet.</p>}</section>
      </div>
    </>
  );
}
