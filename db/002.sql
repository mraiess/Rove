ALTER TABLE vehicles ADD COLUMN return_revision integer NOT NULL DEFAULT 0;
UPDATE vehicles SET return_revision=1 WHERE needs_clearance;
