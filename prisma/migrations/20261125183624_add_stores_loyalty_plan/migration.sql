/*
  Warnings:

  - You are about to drop the column `maxStores` on the `Merchant` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Merchant" DROP COLUMN "maxStores";

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "maxStores" INTEGER DEFAULT 1;
