import { NextResponse } from 'next/server';
import { getActor } from '@/lib/auth';
import { convertInquiryToSupplier, InquiryError } from '@/lib/sell-with-us.server';

// POST — add the applicant to Suppliers and mark the application accepted
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!actor.can('suppliers.manage')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await params;
  try {
    const { supplier, linkedExisting } = await convertInquiryToSupplier(actor.merchantId, id);
    return NextResponse.json({ supplierId: supplier.id, name: supplier.name, linkedExisting });
  } catch (err) {
    if (err instanceof InquiryError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error('convert seller inquiry', err);
    return NextResponse.json({ error: 'Could not add the supplier' }, { status: 500 });
  }
}
