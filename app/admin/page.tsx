'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { useAuth } from '@/components/FirebaseProvider';
import { ADMIN_EMAIL } from '@/lib/catalog-data';

export default function AdminPage() {
  const { user, authReady, isAdmin, authError, signInWithGoogle, logOut } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-sm text-zinc-500">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 p-6">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 space-y-6 text-center">
          <ShieldCheck className="w-10 h-10 text-amber-700 mx-auto" />
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              Warung Daeng Admin
            </h1>
            <p className="text-sm text-zinc-600">
              Sign in with an authorized Google account to manage products, orders, payment gateways, and store settings.
            </p>
          </div>

          {authError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {authError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full py-3 px-4 text-sm font-semibold bg-zinc-900 text-white rounded-lg hover:bg-amber-700 transition-colors cursor-pointer"
          >
            Sign in with Google
          </button>

          <Link href="/" className="block text-xs text-zinc-500 hover:text-zinc-900">
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 p-6">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 space-y-5 text-center">
          <h1 className="font-display text-xl font-bold text-zinc-900">
            Access Restricted
          </h1>
          <p className="text-sm text-zinc-600">
            Your signed-in account (<span className="font-mono">{user.email}</span>) does not have staff or administrator permissions. Authorized owner: <span className="font-mono">{ADMIN_EMAIL}</span>.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/"
              className="px-4 py-2 text-sm font-medium border border-zinc-300 rounded-lg hover:bg-stone-50"
            >
              Storefront
            </Link>
            <button
              type="button"
              onClick={() => void logOut()}
              className="px-4 py-2 text-sm font-medium bg-zinc-900 text-white rounded-lg cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <AdminDashboard />;
}
