-- Saved grids are private unless their owner shares them: only the owner can
-- open a private grid's link (/studio?g=<id>), anyone with the link can open
-- a shared one. 1 = shared, 0 = private.
--
-- The grids saved before this migration get 0: they become private, and the
-- links already sent stop working until their owner shares them again.
ALTER TABLE grids ADD COLUMN shared INTEGER NOT NULL DEFAULT 0;
