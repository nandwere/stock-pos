// src/lib/store-access.ts — which store does this sale belong to, and may this user sell there?
import { prisma } from '@/lib/prisma';

export class StoreAccessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function resolveStoreId(p: {
  merchantId: string; userId: string; isAdmin: boolean; requested?: string | null;
}): Promise<string> {
  const { merchantId, userId, isAdmin, requested } = p;

  if (requested) {
    const store = await prisma.store.findFirst({ where: { id: requested, merchantId, isActive: true }, select: { id: true } });
    if (!store) throw new StoreAccessError(400, 'The selected store is not available.');
    if (!isAdmin) {
      const link = await prisma.userStore.findUnique({ where: { userId_storeId: { userId, storeId: requested } } });
      if (!link) throw new StoreAccessError(403, 'You are not assigned to that store.');
    }
    return store.id;
  }

  // No store sent (old client / single-store merchant): fall back sensibly.
  if (isAdmin) {
    const def = await prisma.store.findFirst({ where: { merchantId, isDefault: true, isActive: true }, select: { id: true } });
    if (def) return def.id;
  } else {
    const link = await prisma.userStore.findFirst({
      where: { userId, store: { merchantId, isActive: true } },
      orderBy: { store: { isDefault: 'desc' } },
      select: { storeId: true },
    });
    if (link) return link.storeId;
  }
  throw new StoreAccessError(400, 'No store is assigned to your account.');
}

/** ADAPT to however your user object marks admins. Used by every route that resolves a store. */
export const isAdminUser = (user: any) => Boolean(user?.isSuperAdmin || user?.role?.isAdmin);