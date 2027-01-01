'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '@/lib/firebase';
import { ADMIN_EMAIL } from '@/lib/catalog-data';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import type { UserRole } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  role: UserRole;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authReady: false,
  role: 'customer',
  isAdmin: false,
  authError: null,
  signInWithGoogle: async () => {},
  logOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('UI Boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-50 p-6">
          <div className="max-w-md w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-semibold text-zinc-900">Something went wrong</h2>
            <p className="text-sm text-zinc-600">
              A database or interface error occurred. Please reload the page and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<UserRole>('customer');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      void testConnection();
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setRole('customer');
        setAuthReady(true);
        return;
      }

      const isBootstrapOwner =
        nextUser.emailVerified && nextUser.email === ADMIN_EMAIL;

      if (isBootstrapOwner) {
        setRole('super_admin');
        setAuthReady(true);
        // Ensure admin profile exists softly without blocking UI
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: nextUser.uid,
              displayName: (nextUser.displayName || 'Business Owner').slice(0, 120),
              role: 'super_admin',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          // Log structured error context without breaking login flow
          try {
            handleFirestoreError(err, OperationType.WRITE, `users/${nextUser.uid}`);
          } catch {
            // handled
          }
        }
        return;
      }

      // Check Firestore role for non-bootstrap users
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data();
          setRole((data.role as UserRole) || 'customer');
        } else if (nextUser.emailVerified) {
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || 'Customer').slice(0, 120),
            role: 'customer',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setRole('customer');
        }
      } catch {
        setRole('customer');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      setAuthError(msg);
      throw error;
    }
  };

  const logOut = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const isAdmin =
    Boolean(user?.emailVerified) &&
    (user?.email === ADMIN_EMAIL ||
      role === 'super_admin' ||
      role === 'business_owner' ||
      role === 'admin' ||
      role === 'cashier' ||
      role === 'staff');

  return (
    <FirebaseErrorBoundary>
      <AuthContext.Provider
        value={{ user, authReady, role, isAdmin, authError, signInWithGoogle, logOut }}
      >
        {children}
      </AuthContext.Provider>
    </FirebaseErrorBoundary>
  );
}
