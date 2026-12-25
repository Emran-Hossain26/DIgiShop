-- ============================================================================
-- DigiShop Production Auth Migration (Neon PostgreSQL SQL Editor Compatible)
-- Run this once on an existing Neon database created from neon_setup.sql.
-- Safe to re-run (all statements are idempotent).
-- ============================================================================

-- 1. Add firebase_uid (nullable unique) and updated_at to users table
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "firebase_uid" text;

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp DEFAULT now() NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_firebase_uid_unique"
  ON "users" ("firebase_uid")
  WHERE "firebase_uid" IS NOT NULL;

-- 2. Ensure email uniqueness and lookup index for fast auth queries
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique"
  ON "users" ("email");

-- 3. Password reset tokens table (stores SHA-256 hashes only, 30-min single-use)
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL,
  "used_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx"
  ON "password_reset_tokens" ("user_id");

-- 4. Optional cleanup: revoke any old demo sessions
DELETE FROM "auth_sessions"
WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "is_demo" = true);
