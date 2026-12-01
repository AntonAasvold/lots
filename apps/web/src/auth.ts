/**
 * OIDC Authorization Code + PKCE (F3-01). Access token stays in memory only
 * (same approach as Petvold ADR 0035 / backoffice auth).
 */
import { InMemoryWebStorage, UserManager, WebStorageStateStore } from 'oidc-client-ts';

export type Session = {
  kind: 'oidc';
  token(): Promise<string | null>;
  signIn(returnPath?: string): Promise<void>;
  completeSignIn(): Promise<string>;
  signOut(): Promise<void>;
};

export type OidcConfig = {
  authority: string;
  clientId: string;
  scope?: string;
};

function createUserManager(config: OidcConfig): UserManager {
  return new UserManager({
    authority: config.authority,
    client_id: config.clientId,
    redirect_uri: `${location.origin}/callback`,
    post_logout_redirect_uri: location.origin,
    response_type: 'code',
    scope: config.scope ?? 'openid profile email',
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    automaticSilentRenew: true,
  });
}

export function createOidcSession(config: OidcConfig): Session {
  let users: UserManager | null = null;
  const manager = () => {
    users ??= createUserManager(config);
    return users;
  };

  return {
    kind: 'oidc',
    token: async () => {
      const user = await manager().getUser();
      return user && !user.expired ? user.access_token : null;
    },
    signIn: async (returnPath = '/') => {
      await manager().signinRedirect({ state: returnPath });
    },
    completeSignIn: async () => {
      const user = await manager().signinRedirectCallback();
      return typeof user.state === 'string' && user.state.startsWith('/') ? user.state : '/';
    },
    signOut: async () => {
      await manager().removeUser();
      await manager().signoutRedirect().catch(() => undefined);
    },
  };
}

export function sessionFromEnv(env: Record<string, string | undefined>): Session {
  const authority = env.VITE_OIDC_ISSUER;
  const clientId = env.VITE_OIDC_CLIENT_ID ?? 'lots-web';
  if (!authority) {
    throw new Error('VITE_OIDC_ISSUER is required for the web app');
  }
  return createOidcSession({ authority, clientId, scope: env.VITE_OIDC_SCOPE });
}
