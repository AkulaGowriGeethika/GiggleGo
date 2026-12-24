import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import { checkIsAdmin, getChildLinkForUid } from '../lib/gigglegoService';
import { ChildLink } from '../types/gigglego';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  childLink: ChildLink | null;
  signingIn: boolean;
  signInGoogle: () => Promise<User>;
  logOut: () => Promise<void>;
  refreshRoleClaims: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [childLink, setChildLink] = useState<ChildLink | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const hydrate = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setIsAdmin(false);
      setChildLink(null);
      return;
    }
    const [adminFlag, link] = await Promise.all([
      checkIsAdmin(currentUser.uid),
      getChildLinkForUid(currentUser.uid),
    ]);
    setIsAdmin(adminFlag);
    setChildLink(link);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      await hydrate(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, [hydrate]);

  const signInGoogle = useCallback(async () => {
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await hydrate(cred.user);
      return cred.user;
    } finally {
      setSigningIn(false);
    }
  }, [hydrate]);

  const logOut = useCallback(async () => {
    await signOut(auth);
    setIsAdmin(false);
    setChildLink(null);
  }, []);

  const refreshRoleClaims = useCallback(async () => {
    await hydrate(auth.currentUser);
  }, [hydrate]);

  return (
    <AuthContext.Provider
      value={{ user, authReady, isAdmin, childLink, signingIn, signInGoogle, logOut, refreshRoleClaims }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
