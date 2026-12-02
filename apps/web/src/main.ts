import './styles/tokens.css';
import { sessionFromEnv } from './auth.ts';
import { TkApp } from './tk-app.ts';

const app = new TkApp();
app.session = sessionFromEnv(import.meta.env as Record<string, string | undefined>);
app.apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
document.body.append(app);
