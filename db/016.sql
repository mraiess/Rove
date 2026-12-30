-- Wrong code attempts belong to a single access link. Issuing a new link
-- immediately discards the old window, even on the same booking.
ALTER TABLE trip_grants
  ADD COLUMN failures smallint NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 10),
  ADD COLUMN failed_since timestamptz,
  ADD CONSTRAINT trip_failure_window CHECK ((failures=0) = (failed_since IS NULL));
