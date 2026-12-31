import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  type AuthUser,
  fetchAuthConfig,
  fetchAuthMe,
  postAuthLogout,
  postAuthRefresh,
} from './api';
import { DEFAULT_API_BASE_URL } from './constants';

interface AuthContextValue {
  apiBaseUrl: string;
  setApiBaseUrl: (url: string) => void;
  user: AuthUser | null;
  loading: boolean;
  googleConfigured: boolean;
  googleOAuthConfigured: boolean;
  refreshAuth: () => Promise<void>;
  startGoogleSignIn: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  apiBaseUrl: DEFAULT_API_BASE_URL,
  setApiBaseUrl: () => {},
  user: null,
  loading: false,
  googleConfigured: false,
  googleOAuthConfigured: false,
  refreshAuth: async () => {},
  startGoogleSignIn: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(Boolean(DEFAULT_API_BASE_URL));
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);

  const refreshAuth = useCallback(async () => {
    const clean = apiBaseUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setUser(null);
      setGoogleConfigured(false);
      setGoogleOAuthConfigured(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [cfg, me] = await Promise.all([
        fetchAuthConfig(clean).catch(() => ({
          googleConfigured: false,
          googleOAuthConfigured: false,
          googleClientId: null,
        })),
        fetchAuthMe(clean).catch(() => ({ authenticated: false, user: null })),
      ]);
      setGoogleConfigured(cfg.googleConfigured);
      setGoogleOAuthConfigured(cfg.googleOAuthConfigured);
      setUser(me.authenticated ? me.user : null);

      // Silently refresh active session sliding expiry
      if (me.authenticated) {
        postAuthRefresh(clean)
          .then((res) => setUser(res.user))
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const startGoogleSignIn = useCallback(() => {
    const clean = apiBaseUrl.trim().replace(/\/+$/, '');
    if (!clean) return;
    window.location.href = `${clean}/api/auth/google/start`;
  }, [apiBaseUrl]);

  const logout = useCallback(async () => {
    const clean = apiBaseUrl.trim().replace(/\/+$/, '');
    if (clean) {
      await postAuthLogout(clean).catch(() => {});
    }
    setUser(null);
  }, [apiBaseUrl]);

  return (
    <AuthContext.Provider
      value={{
        apiBaseUrl,
        setApiBaseUrl,
        user,
        loading,
        googleConfigured,
        googleOAuthConfigured,
        refreshAuth,
        startGoogleSignIn,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
