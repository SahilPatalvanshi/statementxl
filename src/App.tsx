import { findRoute } from './routes';
import Home from './pages/Home';
import Bank from './pages/Bank';
import Privacy from './pages/Privacy';
import NotFound from './pages/NotFound';
import './App.css';

/** Each route is a separate static HTML file, so routing is just "which page is this?". */
export default function App({ path }: { path: string }) {
  const r = findRoute(path);
  switch (r.kind) {
    case 'home':
      return <Home />;
    case 'bank':
      return <Bank page={r.page} />;
    case 'privacy':
      return <Privacy />;
    default:
      return <NotFound />;
  }
}
