import { useState, type FormEvent } from 'react';
import { NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { CITIES, type City, type UserRole } from '../../core/types/domain';
import { isCity } from '../../core/utils';
import { useApp } from '../../context/AppContext';

const ROLE_HOME: Record<UserRole, string> = { customer: '/', organizer: '/organizer', admin: '/admin' };

export function Header() {
  const { city, setCity, role, setRole } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');             // a controlled input: React state is the single source of truth

  const submit = (e: FormEvent) => { e.preventDefault(); navigate(`/search?q=${encodeURIComponent(q.trim())}`); };
  const nav = (to: string, label: string, end = false) => <li><NavLink to={to} end={end}>{label}</NavLink></li>;

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <NavLink className="brand" to="/"><img src={`${import.meta.env.BASE_URL}assets/brand/halfstub-logo-on-dark.svg`} alt="Halfstub, home" width={132} height={29} /></NavLink>
        <nav className="main-nav" aria-label="Primary">
          <ul>
            {nav('/', 'Home', true)}{nav('/movies', 'Movies')}{nav('/events', 'Events')}{nav('/wallet', 'My tickets')}
            {role === 'organizer' ? nav('/organizer', 'Organizer dashboard') : null}
            {role === 'admin' ? nav('/admin', 'Admin console') : null}
          </ul>
        </nav>
        <form className="header-search" role="search" aria-label="Search all of Halfstub" onSubmit={submit}>
          <label className="vh" htmlFor="site-search">Search movies and events</label>
          <input id="site-search" name="q" type="search" placeholder="Search movies and events" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="btn btn--small">Search</button>
        </form>
        <div className="header-tools">
          <label className="vh" htmlFor="city-select">City</label>
          <select id="city-select" value={city} onChange={(e) => { if (isCity(e.target.value)) setCity(e.target.value as City); }}>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="vh" htmlFor="role-select">Demo role (not a real sign-in)</label>
          <select id="role-select" value={role} onChange={(e) => { const next = e.target.value as UserRole; setRole(next); navigate(ROLE_HOME[next]); }}>
            <option value="customer">Customer</option><option value="organizer">Organizer</option><option value="admin">Admin</option>
          </select>
        </div>
      </div>
    </header>
  );
}
