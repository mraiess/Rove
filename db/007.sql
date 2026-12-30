CREATE TABLE import_batches(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies,
  fingerprint text NOT NULL,
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(agency_id,fingerprint),
  FOREIGN KEY (agency_id,actor_id) REFERENCES staff(agency_id,id)
);
