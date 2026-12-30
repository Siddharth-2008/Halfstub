import { Link, useParams } from 'react-router-dom';
import { findBooking } from '../core/services/booking';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { EmptyPanel } from '../components/common/States';
import { TicketCard } from '../components/common/Cards';

export function ConfirmationPage() {
  const { ref = '' } = useParams();
  useDocumentTitle('Booking confirmed');
  const booking = findBooking(ref);
  if (!booking) return <div className="wrap"><EmptyPanel title="We could not find that booking" text="Check your wallet for your tickets."><Link className="btn" to="/wallet">Open my tickets</Link></EmptyPanel></div>;
  return (
    <div className="wrap confirmation">
      <div className="confirmation__head"><p className="tag tag--ok">Booking confirmed</p><h1>You are going</h1>
        <p>Your reference is {booking.ref}. A confirmation would be emailed to {booking.customer.email} in a real system. Nothing is sent here.</p></div>
      <TicketCard booking={booking} level="h2" />
      <div className="state__actions"><Link className="btn btn--primary" to="/wallet">View in my tickets</Link><Link className="btn btn--ghost" to="/">Back to home</Link></div>
    </div>
  );
}
