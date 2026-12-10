import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { findRoute } from './routes';

const root = document.getElementById('root')!;
const path = location.pathname;
const app = (
  <StrictMode>
    <App path={path} />
  </StrictMode>
);

if (root.firstElementChild) hydrateRoot(root, app);
else {
  // Dev server: pages are not pre-rendered, so set the title here.
  document.title = findRoute(path).title;
  createRoot(root).render(app);
}
