CREATE TABLE IF NOT EXISTS xo_rooms (
 id uuid PRIMARY KEY,
 code text NOT NULL UNIQUE CHECK (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
 creator_id text NOT NULL,
 x_id text NOT NULL,
 o_id text,
 state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours')
);
CREATE INDEX IF NOT EXISTS xo_rooms_created_by ON xo_rooms(creator_id,created_at);
CREATE TABLE IF NOT EXISTS xo_members (
 room_id uuid NOT NULL REFERENCES xo_rooms(id) ON DELETE CASCADE,
 user_id text NOT NULL,
 role text NOT NULL CHECK(role IN ('X','O','spectator')),
 display_name text NOT NULL,
 joined_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(room_id,user_id)
);
CREATE TABLE IF NOT EXISTS xo_limits (
 principal text NOT NULL,
 bucket text NOT NULL,
 count integer NOT NULL DEFAULT 1,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(principal,bucket)
);
