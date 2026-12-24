-- Add updated_at column to the users table (Drizzle schema now expects it).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "updated_at" timestamp NOT NULL DEFAULT now();
