-- AlterTable
ALTER TABLE "EventRSVP" ADD COLUMN     "editTokenHash" TEXT;

-- AlterTable
ALTER TABLE "NewsletterSubscription" ADD COLUMN     "confirmationHash" TEXT,
ADD COLUMN     "confirmationUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "FormRateLimit" (
    "key" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "FormRateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "FormRateLimit_expiresAt_idx" ON "FormRateLimit"("expiresAt");
