'use client';

import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import {
  checkGoogleRedirectResult,
  getFirebaseAuth,
  isFirebaseConfigured,
  signOutFirebase,
} from '@/lib/firebase/client';

export type UserProfile = components['schemas']['UserProfileDto'];

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  profileError: string | null;
  idToken: string | null;
  loading: boolean;
  refreshProfile: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  profileError: null,
  idToken: null,
  loading: true,
  refreshProfile: async () => null,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const syncBackendProfile = useCallback(async (fbUser: FirebaseUser | null) => {
    if (!fbUser) {
      setIdToken(null);
      setProfile(null);
      setProfileError(null);
      return null;
    }

    const token = await fbUser.getIdToken();
    setIdToken(token);
    setProfileError(null);

    try {
      const client = createAuthedClient(token);
      const res = await client.GET('/auth/me');
      const data = await unwrapApi(res);
      setProfile(data);
      return data;
    } catch (err) {
      setProfile(null);
      setProfileError(
        extractApiError(
          err,
          'Could not reach RiveFlow API to sync your profile. Check backend status and retry.',
        ),
      );
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    void checkGoogleRedirectResult().catch(() => {});

    const unsub = onAuthStateChanged(getFirebaseAuth(), async (user) => {
      setFirebaseUser(user);
      await syncBackendProfile(user);
      setLoading(false);
    });

    return () => unsub();
  }, [syncBackendProfile]);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser) return null;
    return syncBackendProfile(firebaseUser);
  }, [firebaseUser, syncBackendProfile]);

  const logout = useCallback(async () => {
    await signOutFirebase();
    setFirebaseUser(null);
    setIdToken(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        profileError,
        idToken,
        loading,
        refreshProfile,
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
