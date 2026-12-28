-- ============================================================================
-- DigiShop Vendor Onboarding Migration (Neon PostgreSQL SQL Editor Compatible)
-- Run once on an existing database created from neon_setup.sql.
-- Safe to re-run (all statements are idempotent).
-- ============================================================================

-- 1. Vendor profile / review fields
ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "nid_number" text NOT NULL DEFAULT '';

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "trade_license_number" text NOT NULL DEFAULT '';

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "admin_notes" text NOT NULL DEFAULT '';

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "rejection_reason" text NOT NULL DEFAULT '';

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "reviewed_by" text NOT NULL DEFAULT '';

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp;

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp DEFAULT now() NOT NULL;

ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "logo_url" text NOT NULL DEFAULT '';

-- 2. Best-effort backfill of legacy combined NID/Trade License field
UPDATE "vendors"
SET "nid_number" = "nid_or_trade_license"
WHERE "nid_number" = ''
  AND "nid_or_trade_license" <> ''
  AND ("nid_or_trade_license" ILIKE 'NID%' OR "nid_or_trade_license" ~ '^[0-9]+$');

UPDATE "vendors"
SET "trade_license_number" = "nid_or_trade_license"
WHERE "trade_license_number" = ''
  AND "nid_or_trade_license" <> ''
  AND ("nid_or_trade_license" ILIKE 'TRAD%' OR "nid_or_trade_license" ILIKE 'TL%');

-- 3. Vendor KYC documents (base64 payloads, admin-protected download)
CREATE TABLE IF NOT EXISTS "vendor_documents" (
  "id" serial PRIMARY KEY NOT NULL,
  "vendor_id" integer NOT NULL REFERENCES "vendors"("id") ON DELETE CASCADE,
  "doc_type" text DEFAULT 'other' NOT NULL,
  "file_name" text NOT NULL,
  "mime_type" text NOT NULL,
  "file_size" integer DEFAULT 0 NOT NULL,
  "data_base64" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "vendor_documents_vendor_id_idx"
  ON "vendor_documents" ("vendor_id");

-- 4. Hashed one-time vendor onboarding tokens
--    purpose: 'application_link' (signup -> vendor form) or 'set_password' (approved invite)
CREATE TABLE IF NOT EXISTS "vendor_tokens" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "vendor_id" integer REFERENCES "vendors"("id") ON DELETE CASCADE,
  "purpose" text NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL,
  "used_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "vendor_tokens_user_id_idx"
  ON "vendor_tokens" ("user_id");

CREATE INDEX IF NOT EXISTS "vendor_tokens_vendor_id_idx"
  ON "vendor_tokens" ("vendor_id");

CREATE INDEX IF NOT EXISTS "vendor_tokens_purpose_idx"
  ON "vendor_tokens" ("purpose");
