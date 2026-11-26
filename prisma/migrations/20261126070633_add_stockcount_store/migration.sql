-- AlterTable
ALTER TABLE "StockCount" ADD COLUMN     "storeId" TEXT;

-- CreateIndex
CREATE INDEX "StockCount_merchantId_storeId_idx" ON "StockCount"("merchantId", "storeId");

-- AddForeignKey
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;
