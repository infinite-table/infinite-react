-- Saved Studio grids: one GridSpec (www/src/components/studio/spec.ts) each.
-- The id is random and also the grid's share link (/studio?g=<id>): anyone
-- with it can open the grid; only its owner can change or delete it.
CREATE TABLE grids (
  id TEXT PRIMARY KEY,
  -- the Clerk user id (user_...)
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  framework TEXT NOT NULL,
  -- the GridSpec, as JSON
  spec TEXT NOT NULL,
  -- milliseconds since the epoch
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX grids_by_user ON grids (user_id, updated_at DESC);
