"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as fbSignOut, type User,
} from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { clean } from "@/lib/firebase/helpers";
import type { UserProfile } from "@/types";

export interface SignUpInput { name: string; email: string; password: string; universityId?: string; interests?: string[] }

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  /** true when the signed-in user's profile could not be read (permissions or connection) */
  profileError: boolean;
  /** true until we know whether someone is signed in AND (if so) their profile has loaded */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Creates the missing student profile for a signed-in account that has none (rules force role=student). */
  createMissingProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState(false);

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubProfile?.();
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setProfileReady(true);
        return;
      }
      setProfileReady(false);
      setProfileError(false);
      // Live profile: role changes (e.g. accepting a president assignment) show up immediately.
      unsubProfile = onSnapshot(
        doc(db, "users", u.uid),
        (snap) => {
          setProfile(snap.exists() ? ({ ...snap.data(), uid: snap.id } as UserProfile) : null);
          setProfileError(false);
          setProfileReady(true);
        },
        (err) => {
          console.error("Could not load the user profile", err);
          setProfile(null);
          setProfileError(true);
          setProfileReady(true);
        },
      );
    });
    return () => {
      unsubProfile?.();
      unsubAuth();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    // Role is always "student"; Firestore rules reject anything else on create.
    await setDoc(
      doc(db, "users", cred.user.uid),
      clean({
        uid: cred.user.uid,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        universityId: input.universityId?.trim() || undefined,
        interests: input.interests ?? [],
        role: "student",
        createdAt: Date.now(),
      }),
    );
  }, []);

  const signOut = useCallback(() => fbSignOut(auth), []);

  const createMissingProfile = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return;
    await setDoc(
      doc(db, "users", u.uid),
      clean({
        uid: u.uid,
        name: u.displayName?.trim() || (u.email ?? "Student").split("@")[0],
        email: (u.email ?? "").toLowerCase(),
        interests: [],
        role: "student",
        createdAt: Date.now(),
      }),
    );
  }, []);
  const resetPassword = useCallback((email: string) => sendPasswordResetEmail(auth, email.trim()), []);

  const value = useMemo<AuthState>(
    () => ({ user, profile, profileError, loading: !authReady || !profileReady, signIn, signUp, signOut, createMissingProfile, resetPassword }),
    [user, profile, profileError, authReady, profileReady, signIn, signUp, signOut, createMissingProfile, resetPassword],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}