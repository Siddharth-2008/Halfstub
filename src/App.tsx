import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AnnounceProvider } from './context/AnnounceContext';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LoadingPanel } from './components/common/States';
import { HomePage } from './pages/HomePage';
import { MoviesPage } from './pages/MoviesPage';
import { EventsPage } from './pages/EventsPage';
import { SearchPage } from './pages/SearchPage';
import { MoviePage } from './pages/MoviePage';
import { EventPage } from './pages/EventPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ConfirmationPage } from './pages/ConfirmationPage';
import { WalletPage } from './pages/WalletPage';
import { OrganizerPage } from './pages/OrganizerPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RequireRole } from './components/common/RequireRole';

// The seat page contains the 3D auditorium (Three.js is large), so it is loaded only when a customer actually opens it.
const SeatsPage = lazy(() => import('./pages/SeatsPage'));

/** Routing table. Each URL shows one page component inside the shared Layout. */
export function App() {
  return (
    <AnnounceProvider>
      <AppProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="movies" element={<MoviesPage />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="movies/:id" element={<MoviePage />} />
            <Route path="events/:id" element={<EventPage />} />
            <Route path="seats/:showId" element={<ErrorBoundary label="the seat page"><Suspense fallback={<LoadingPanel text="Opening the auditorium…" />}><SeatsPage /></Suspense></ErrorBoundary>} />
            <Route path="checkout/:holdId" element={<CheckoutPage />} />
            <Route path="confirmation/:ref" element={<ConfirmationPage />} />
            <Route path="wallet" element={<WalletPage />} />
            <Route path="organizer" element={<RequireRole role="organizer"><OrganizerPage /></RequireRole>} />
            <Route path="admin" element={<RequireRole role="admin"><AdminPage /></RequireRole>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AppProvider>
    </AnnounceProvider>
  );
}
