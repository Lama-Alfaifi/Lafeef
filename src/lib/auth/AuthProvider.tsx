"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as fbSignOut, type User,
} from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import { clean } from "@/lib/firebase/helpers";
import type { UserProfile } from "@/types";
import { clientEmailPolicy, evaluateEmailEligibility, type EmailEligibility } from "./emailPolicy";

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
  /** Client-side mirror of the server email policy, for UX states only. */
  emailEligibility: EmailEligibility;
  resendVerification: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubProfile?.();
      setUser(u);
      setEmailVerified(u?.emailVerified ?? false);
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

  const emailEligibility = useMemo<EmailEligibility>(() => {
    if (!user) return { ok: false, reason: "missing_email" };
    return evaluateEmailEligibility({ email: user.email, emailVerified }, clientEmailPolicy());
  }, [user, emailVerified]);

  // Sync derived claims (role + emailEligible) once per identity/role.
  useEffect(() => {
    if (!user || !profile || !emailEligibility.ok) return;
    const key = `${user.uid}:${profile.role}:${emailVerified}`;
    if (syncedFor.current === key) return;
    syncedFor.current = key;
    void (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: "{}",
        });
        if (res.ok) await user.getIdToken(true);
        else syncedFor.current = null;
      } catch {
        syncedFor.current = null;
      }
    })();
  }, [user, profile, emailEligibility, emailVerified]);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    await sendEmailVerification(cred.user).catch(() => undefined);
    // Role is always "student"; Firestore rules reject anything else on create.
    await setDoc(
      doc(db, "users", cred.user.uid),
      clean({
        uid: cred.user.uid,
        name: input.name.trim().slice(0, 100),
        email: input.email.trim(),
        universityId: input.universityId?.trim().slice(0, 32) || undefined,
        interests: (input.interests ?? []).slice(0, 20),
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
        email: u.email ?? "",
        interests: [],
        role: "student",
        createdAt: Date.now(),
      }),
    );
  }, []);
  const resetPassword = useCallback((email: string) => sendPasswordResetEmail(auth, email.trim()), []);
  const resendVerification = useCallback(async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  }, []);
  const refreshAuth = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return;
    await u.reload();
    setEmailVerified(u.emailVerified);
    syncedFor.current = null;
    await u.getIdToken(true);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user, profile, profileError, loading: !authReady || !profileReady,
      signIn, signUp, signOut, createMissingProfile, resetPassword,
      emailEligibility, resendVerification, refreshAuth,
    }),
    [user, profile, profileError, authReady, profileReady, signIn, signUp, signOut, createMissingProfile, resetPassword, emailEligibility, resendVerification, refreshAuth],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}