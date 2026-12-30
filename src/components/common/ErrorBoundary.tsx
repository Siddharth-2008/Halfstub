import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode; label?: string; fallback?: ReactNode }
interface State { error: Error | null }

/** Catches errors thrown while React draws its children, so one broken part shows a message instead of a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo): void { console.error('ErrorBoundary caught:', error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return (
      <div className="wrap"><div className="state state--error" role="alert">
        <h2>Something went wrong{this.props.label ? ` on ${this.props.label}` : ''}</h2>
        <p>The rest of Halfstub is still working.</p><p className="state__detail">{this.state.error.message}</p>
        <button type="button" className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
      </div></div>
    );
  }
}
