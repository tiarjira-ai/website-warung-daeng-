import { NextRequest } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { ADMIN_EMAIL } from './catalog-data';
import { DEFAULT_TENANT_ID } from './tenant-data';

export interface VerifiedAdminContext {
  ok: boolean;
  email?: string;
  tenant_id?: string;
  role?: 'platform_super_admin' | 'business_owner';
}

export async function verifyAdminRequest(req: NextRequest): Promise<VerifiedAdminContext> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return { ok: false };

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const account = data.users?.[0];
    if (!account?.email || !account.emailVerified) {
      return { ok: false };
    }
    if (account.email !== ADMIN_EMAIL) {
      return { ok: false };
    }
    return {
      ok: true,
      email: account.email,
      tenant_id: DEFAULT_TENANT_ID,
      role: 'platform_super_admin',
    };
  } catch {
    return { ok: false };
  }
}
