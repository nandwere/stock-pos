-- Append-only record of who did what. No foreign keys on purpose: entries must outlive the users and records they describe.
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "entity" TEXT,
    "entityId" TEXT,
    "method" TEXT,
    "path" TEXT,
    "status" INTEGER,
    "ip" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_merchantId_createdAt_idx" ON "AuditLog"("merchantId", "createdAt");
CREATE INDEX "AuditLog_merchantId_userId_createdAt_idx" ON "AuditLog"("merchantId", "userId", "createdAt");
CREATE INDEX "AuditLog_merchantId_entity_createdAt_idx" ON "AuditLog"("merchantId", "entity", "createdAt");
