import './styles/tokens.css';
import { sessionFromEnv } from './auth.ts';
import './tk-app.ts';

const app = document.querySelector('tk-app');
if (!app) {
  throw new Error('missing <tk-app> in index.html');
}

app.session = sessionFromEnv(import.meta.env as Record<string, string | undefined>);
app.apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
