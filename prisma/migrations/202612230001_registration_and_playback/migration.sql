-- Existing RSVPs remain counted. The route explicitly stages new registrations.
ALTER TABLE "EventRSVP" ADD COLUMN "pending" BOOLEAN NOT NULL DEFAULT false;

-- Changing the default does not change the status of any existing subscriber.
ALTER TABLE "NewsletterSubscription" ALTER COLUMN "isActive" SET DEFAULT false;

CREATE TABLE "SpotifyCredential" (
    "id" TEXT NOT NULL,
    "ciphertext" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SpotifyCredential_pkey" PRIMARY KEY ("id")
);
