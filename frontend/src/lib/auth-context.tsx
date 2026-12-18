"use client";

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { firebaseAuth, firebaseConfigured } from "@/lib/firebase";

type AuthContextValue = {
  user: User | null;
  ready: boolean;
  configured: boolean;
  signIn: (email: string, password: string, create?: boolean) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);

  useEffect(() => {
    if (!firebaseAuth) return;
    return onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      setReady(true);
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready,
      configured: firebaseConfigured,
      signIn: async (email, password, create = false) => {
        if (!firebaseAuth) throw new Error("Sign-in is not connected yet. Add your Firebase web settings to frontend/.env.local.");
        const credential = create
          ? await createUserWithEmailAndPassword(firebaseAuth, email, password)
          : await signInWithEmailAndPassword(firebaseAuth, email, password);
        setUser(credential.user);
      },
      signInGoogle: async () => {
        if (!firebaseAuth) throw new Error("Sign-in is not connected yet. Add your Firebase web settings to frontend/.env.local.");
        const credential = await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
        setUser(credential.user);
      },
      signOutUser: async () => {
        if (firebaseAuth) {
          await signOut(firebaseAuth);
          setUser(null);
        }
      },
    }),
    [user, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
