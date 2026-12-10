import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import { ROUTES, headHtml, fileFor, url } from './routes';
import { HOME_FAQ, BANK_COUNT } from './content/faq';
import { BANK_PAGES } from './content/banks';
import { SITE } from './site';

export { ROUTES, headHtml, fileFor, url, HOME_FAQ, BANK_COUNT, BANK_PAGES, SITE };

export function render(path: string): string {
  return renderToString(
    <StrictMode>
      <App path={path} />
    </StrictMode>,
  );
}
