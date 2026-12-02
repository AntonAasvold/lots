/**
 * Lots handläggarapp: Web Awesome styles + Lots theme, local icons, OIDC session, <tk-app>.
 * Setup mirrors Petvold backoffice (webawesome → tokens → theme → icons).
 */
import '@awesome.me/webawesome/dist/styles/webawesome.css';
import './styles/tokens.css';
import './styles/lots-theme.css';
import './icons.ts';
import { sessionFromEnv } from './auth.ts';
import { TkApp } from './tk-app.ts';

const app = new TkApp();
app.session = sessionFromEnv(import.meta.env as Record<string, string | undefined>);
app.apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
document.body.append(app);
