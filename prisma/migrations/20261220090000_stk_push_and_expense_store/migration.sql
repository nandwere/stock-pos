-- Expenses record which store's till paid them (so float can subtract cash expenses)
ALTER TABLE "Expense" ADD COLUMN "storeId" TEXT;
CREATE INDEX "Expense_merchantId_storeId_paidAt_idx" ON "Expense"("merchantId", "storeId", "paidAt");
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Float close snapshots
ALTER TABLE "FloatSession" ADD COLUMN "cashExpenses" DECIMAL(12,2);
ALTER TABLE "FloatSession" ADD COLUMN "stkCollected" DECIMAL(12,2);

-- Storefront orders paid up front by STK Push
ALTER TABLE "Order" ADD COLUMN "paidAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "paymentRef" TEXT;

-- STK Push
CREATE TYPE "StkPurpose" AS ENUM ('SALE', 'REPAYMENT', 'ORDER', 'INVOICE');
CREATE TYPE "StkStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT');

CREATE TABLE "StkPayment" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "purpose" "StkPurpose" NOT NULL,
    "status" "StkStatus" NOT NULL DEFAULT 'PENDING',
    "amount" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "accountRef" TEXT NOT NULL,
    "merchantRequestId" TEXT,
    "checkoutRequestId" TEXT,
    "mpesaReceipt" TEXT,
    "resultCode" INTEGER,
    "resultDesc" TEXT,
    "storeId" TEXT,
    "userId" TEXT,
    "invoiceId" TEXT,
    "orderId" TEXT,
    "saleId" TEXT,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "StkPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StkPayment_checkoutRequestId_key" ON "StkPayment"("checkoutRequestId");
CREATE UNIQUE INDEX "StkPayment_merchantId_mpesaReceipt_key" ON "StkPayment"("merchantId", "mpesaReceipt");
CREATE INDEX "StkPayment_merchantId_status_createdAt_idx" ON "StkPayment"("merchantId", "status", "createdAt");
CREATE INDEX "StkPayment_merchantId_storeId_completedAt_idx" ON "StkPayment"("merchantId", "storeId", "completedAt");
CREATE INDEX "StkPayment_invoiceId_idx" ON "StkPayment"("invoiceId");
CREATE INDEX "StkPayment_orderId_idx" ON "StkPayment"("orderId");
ALTER TABLE "StkPayment" ADD CONSTRAINT "StkPayment_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MerchantMpesa" (
    "merchantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "environment" TEXT NOT NULL DEFAULT 'sandbox',
    "shortcode" TEXT NOT NULL,
    "transactionType" TEXT NOT NULL DEFAULT 'CustomerPayBillOnline',
    "partyB" TEXT,
    "consumerKey" TEXT NOT NULL,
    "consumerSecret" TEXT NOT NULL,
    "passkey" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MerchantMpesa_pkey" PRIMARY KEY ("merchantId")
);
ALTER TABLE "MerchantMpesa" ADD CONSTRAINT "MerchantMpesa_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
