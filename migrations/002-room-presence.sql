ALTER TABLE xo_members ADD COLUMN IF NOT EXISTS last_seen timestamptz DEFAULT now();
ALTER TABLE xo_members ADD COLUMN IF NOT EXISTS explicitly_left boolean NOT NULL DEFAULT false;
