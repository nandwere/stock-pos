-- CreateEnum
CREATE TYPE "FloatSessionStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "AgentTxnType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'FLOAT_BUY_CASH', 'FLOAT_SELL_CASH', 'FLOAT_BUY_BANK', 'FLOAT_SELL_BANK', 'CASH_TO_BANK', 'BANK_TO_CASH', 'COMMISSION', 'OTHER_CASH_IN', 'OTHER_CASH_OUT');

-- CreateTable
CREATE TABLE "FloatSession" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "status" "FloatSessionStatus" NOT NULL DEFAULT 'OPEN',
    "openedById" TEXT NOT NULL,
    "closedById" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "openingCash" DECIMAL(12,2) NOT NULL,
    "openingFloat" DECIMAL(12,2) NOT NULL,
    "cashSales" DECIMAL(12,2),
    "expectedCash" DECIMAL(12,2),
    "expectedFloat" DECIMAL(12,2),
    "closingCash" DECIMAL(12,2),
    "closingFloat" DECIMAL(12,2),
    "cashVariance" DECIMAL(12,2),
    "floatVariance" DECIMAL(12,2),
    "notes" TEXT,

    CONSTRAINT "FloatSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentTransaction" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "AgentTxnType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT,
    "customerPhone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "AgentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FloatSession_merchantId_storeId_status_idx" ON "FloatSession"("merchantId", "storeId", "status");
CREATE INDEX "FloatSession_merchantId_storeId_openedAt_idx" ON "FloatSession"("merchantId", "storeId", "openedAt");
CREATE UNIQUE INDEX "AgentTransaction_merchantId_reference_key" ON "AgentTransaction"("merchantId", "reference");
CREATE INDEX "AgentTransaction_merchantId_sessionId_idx" ON "AgentTransaction"("merchantId", "sessionId");
CREATE INDEX "AgentTransaction_merchantId_storeId_createdAt_idx" ON "AgentTransaction"("merchantId", "storeId", "createdAt");

-- One open float session per store (Prisma cannot express a partial unique index, so it lives here)
CREATE UNIQUE INDEX "FloatSession_one_open_per_store" ON "FloatSession"("storeId") WHERE "status" = 'OPEN';

-- AddForeignKey
ALTER TABLE "FloatSession" ADD CONSTRAINT "FloatSession_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FloatSession" ADD CONSTRAINT "FloatSession_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FloatSession" ADD CONSTRAINT "FloatSession_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FloatSession" ADD CONSTRAINT "FloatSession_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgentTransaction" ADD CONSTRAINT "AgentTransaction_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgentTransaction" ADD CONSTRAINT "AgentTransaction_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AgentTransaction" ADD CONSTRAINT "AgentTransaction_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "FloatSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AgentTransaction" ADD CONSTRAINT "AgentTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AgentTransaction" ADD CONSTRAINT "AgentTransaction_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
