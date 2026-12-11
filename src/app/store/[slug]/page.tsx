// app/store/[slug]/page.tsx
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { StorefrontClient } from './StorefrontClient';
import { getSellWithUsConfig } from '@/lib/sell-with-us.server';

export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  console.log('Storefront slug:', slug); // Log the slug to verify it's being received correctly

  const merchant = await prisma.merchant.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      currency: true,
      storefrontEnabled: true,
      storefrontTagline: true,
      deliveryFee: true,
      isActive: true,
      storefrontPhone: true,
      storefrontWhatsapp: true,
      storefrontEmail: true,
      storefrontAddress: true,
      storefrontLat: true,
      storefrontLng: true,
      storefrontHours: true,
    },
  });

  if (!merchant || !merchant.isActive || !merchant.storefrontEnabled) {
    notFound();
  }

  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where: {
        merchantId: merchant.id, isActive: true, OR: [
          { isService: true },
          { currentStock: { gt: 0 } },
        ], showOnStorefront: true
      },
      select: {
        id: true,
        name: true,
        description: true,
        sellingPrice: true,
        currentStock: true,
        unit: true,
        categoryId: true,
        showOnStorefront: true,
        isService: true,
        imageUrl: true,
        imagePublicId: true,
        packSize: true,
        packLabel: true,
        packPrice: true,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.category.findMany({
      where: { merchantId: merchant.id },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  // A settings problem must never take the whole store down: just hide the section
  const sellWithUs = await getSellWithUsConfig(merchant.id).catch(() => null);

  return (
    <StorefrontClient
      slug={slug}
      sellWithUs={sellWithUs}
      store={{
        name: merchant.name,
        logoUrl: merchant.logoUrl,
        currency: merchant.currency,
        tagline: merchant.storefrontTagline,
        deliveryFee: Number(merchant.deliveryFee),
        phone: merchant.storefrontPhone,
        whatsapp: merchant.storefrontWhatsapp,
        email: merchant.storefrontEmail,
        address: merchant.storefrontAddress,
        lat: merchant.storefrontLat != null ? Number(merchant.storefrontLat) : null,
        lng: merchant.storefrontLng != null ? Number(merchant.storefrontLng) : null,
        hours: merchant.storefrontHours,
      }}
      categories={categories}
      products={products.map((p: any) => ({
        ...p,
        sellingPrice: Number(p.sellingPrice),
        currentStock: Number(p.currentStock),
        packSize: p.packSize != null ? Number(p.packSize) : null,
        packPrice: p.packPrice != null ? Number(p.packPrice) : null,
      }))}
    />
  );
}
