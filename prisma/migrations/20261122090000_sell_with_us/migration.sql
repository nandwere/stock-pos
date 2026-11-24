-- 1) Settings.key was UNIQUE across the whole database, so once one merchant had saved a setting
--    (e.g. tax_rate) no other merchant could ever save it. It is already unique per merchant
--    through Settings_merchantId_key_key, which stays.
DROP INDEX "Settings_key_key";

-- 2) Which store's "Sell with us" link brought a merchant to sign up
ALTER TABLE "Merchant" ADD COLUMN "referredBy" TEXT;

-- 3) "Sell with us" applications to supply products to a merchant's online store
CREATE TYPE "SellerInquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'ACCEPTED', 'DECLINED');

CREATE TABLE "SellerInquiry" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "businessName" TEXT,
    "location" TEXT NOT NULL,
    "offering" TEXT NOT NULL,
    "quantity" TEXT,
    "priceNote" TEXT,
    "message" TEXT,
    "status" "SellerInquiryStatus" NOT NULL DEFAULT 'NEW',
    "internalNotes" TEXT,
    "supplierId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SellerInquiry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SellerInquiry_merchantId_ref_key" ON "SellerInquiry"("merchantId", "ref");
CREATE INDEX "SellerInquiry_merchantId_status_createdAt_idx" ON "SellerInquiry"("merchantId", "status", "createdAt");

ALTER TABLE "SellerInquiry" ADD CONSTRAINT "SellerInquiry_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SellerInquiry" ADD CONSTRAINT "SellerInquiry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
