-- An acknowledgment describes what was displayed. It never authorizes a payment.
ALTER TABLE agencies ADD COLUMN guided boolean NOT NULL DEFAULT false;
ALTER TABLE inspections ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE inspections ADD CONSTRAINT inspection_reference UNIQUE(agency_id,booking_id,id);

CREATE TABLE inspection_reviews (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  inspection_id uuid PRIMARY KEY,
  agreement_revision integer NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(agency_id,booking_id,inspection_id) REFERENCES inspections(agency_id,booking_id,id),
  FOREIGN KEY(booking_id,agreement_revision) REFERENCES agreements(booking_id,revision)
);
ALTER TABLE trip_requests ADD COLUMN inspection_id uuid;
ALTER TABLE trip_requests ADD FOREIGN KEY(agency_id,booking_id,inspection_id)
  REFERENCES inspections(agency_id,booking_id,id);
CREATE INDEX inspection_photos_agency_booking ON inspection_photos(agency_id,booking_id);
CREATE INDEX pending_trip_requests ON trip_requests(agency_id,booking_id) WHERE answer IS NULL;
