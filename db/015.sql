-- An individual can issue one recovery secret. Never store the displayed code.
ALTER TABLE staff
  ADD COLUMN recovery_hash text,
  ADD COLUMN recovery_created timestamptz,
  ADD CONSTRAINT recovery_state CHECK (
    (recovery_hash IS NULL) = (recovery_created IS NULL)
    AND (recovery_hash IS NULL OR (password_hash IS NOT NULL AND email IS NOT NULL))
  );
CREATE INDEX staff_sessions ON sessions(staff_id);
