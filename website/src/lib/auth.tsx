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
  type SavedAccountItem,
  fetchAuthConfig,
  fetchAuthMe,
  fetchSavedAccounts,
  postAuthLogout,
  postAuthRefresh,
  removeSavedDeviceAccount,
  switchActiveAccount,
} from './api';
import { DEFAULT_API_BASE_URL } from './constants';

interface AuthContextValue {
  apiBaseUrl: string;
  setApiBaseUrl: (url: string) => void;
  user: AuthUser | null;
  savedAccounts: SavedAccountItem[];
  loading: boolean;
  googleConfigured: boolean;
  googleOAuthConfigured: boolean;
  refreshAuth: () => Promise<void>;
  startGoogleSignIn: () => void;
  switchAccount: (userId: string) => Promise<void>;
  removeAccount: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  apiBaseUrl: DEFAULT_API_BASE_URL,
  setApiBaseUrl: () => {},
  user: null,
  savedAccounts: [],
  loading: false,
  googleConfigured: false,
  googleOAuthConfigured: false,
  refreshAuth: async () => {},
  startGoogleSignIn: () => {},
  switchAccount: async () => {},
  removeAccount: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountItem[]>([]);
  const [loading, setLoading] = useState(Boolean(DEFAULT_API_BASE_URL));
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);

  const refreshAuth = useCallback(async () => {
    const clean = apiBaseUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setUser(null);
      setSavedAccounts([]);
      setGoogleConfigured(false);
      setGoogleOAuthConfigured(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [cfg, me, accts] = await Promise.all([
        fetchAuthConfig(clean).catch(() => ({
          googleConfigured: false,
          googleOAuthConfigured: false,
          googleClientId: null,
        })),
        fetchAuthMe(clean).catch(() => ({ authenticated: false, user: null })),
        fetchSavedAccounts(clean).catch(() => ({ activeUserId: null, accounts: [] })),
      ]);
      setGoogleConfigured(cfg.googleConfigured);
      setGoogleOAuthConfigured(cfg.googleOAuthConfigured);
      setUser(me.authenticated ? me.user : null);
      setSavedAccounts(accts.accounts);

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

  const switchAccount = useCallback(
    async (userId: string) => {
      const clean = apiBaseUrl.trim().replace(/\/+$/, '');
      if (!clean) return;
      await switchActiveAccount(clean, userId);
      await refreshAuth();
    },
    [apiBaseUrl, refreshAuth]
  );

  const removeAccount = useCallback(
    async (userId: string) => {
      const clean = apiBaseUrl.trim().replace(/\/+$/, '');
      if (!clean) return;
      await removeSavedDeviceAccount(clean, userId);
      await refreshAuth();
    },
    [apiBaseUrl, refreshAuth]
  );

  const logout = useCallback(async () => {
    const clean = apiBaseUrl.trim().replace(/\/+$/, '');
    if (clean) {
      await postAuthLogout(clean).catch(() => {});
    }
    await refreshAuth();
  }, [apiBaseUrl, refreshAuth]);

  return (
    <AuthContext.Provider
      value={{
        apiBaseUrl,
        setApiBaseUrl,
        user,
        savedAccounts,
        loading,
        googleConfigured,
        googleOAuthConfigured,
        refreshAuth,
        startGoogleSignIn,
        switchAccount,
        removeAccount,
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
