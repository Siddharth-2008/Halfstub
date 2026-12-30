import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useEnvironment';
import { EmptyPanel } from '../components/common/States';

export function NotFoundPage() {
  useDocumentTitle('Page not found');
  return <div className="wrap"><EmptyPanel title="That page does not exist" text="The link may be old or mistyped."><Link className="btn btn--primary" to="/">Back to home</Link><Link className="btn" to="/movies">Browse movies</Link></EmptyPanel></div>;
}
