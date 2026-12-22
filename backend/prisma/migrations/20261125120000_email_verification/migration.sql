ALTER TABLE "User"
ADD COLUMN "emailVerifiedAt" TIMESTAMPTZ(3),
ADD COLUMN "emailVerificationTokenHash" TEXT,
ADD COLUMN "emailVerificationExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN "emailVerificationSentAt" TIMESTAMPTZ(3);

UPDATE "User"
SET "emailVerifiedAt" = "createdAt";

CREATE UNIQUE INDEX "User_emailVerificationTokenHash_key"
ON "User"("emailVerificationTokenHash");