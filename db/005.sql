CREATE TABLE inspection_photos (
  id uuid PRIMARY KEY,
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  phase text NOT NULL CHECK(phase IN ('pickup','return')),
  angle text NOT NULL CHECK(angle IN ('front','right','back','left','interior','detail')),
  actor_id uuid NOT NULL,
  taken_at timestamptz NOT NULL DEFAULT now(),
  source_hash text NOT NULL,
  original bytea NOT NULL,
  preview bytea NOT NULL,
  replaced boolean NOT NULL DEFAULT false,
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(agency_id,vehicle_id) REFERENCES vehicles(agency_id,id),
  FOREIGN KEY(agency_id,actor_id) REFERENCES staff(agency_id,id)
);
CREATE UNIQUE INDEX photo_slot ON inspection_photos(booking_id,vehicle_id,phase,angle) WHERE NOT replaced;

CREATE TABLE inspections (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  phase text NOT NULL CHECK(phase IN ('pickup','return')),
  actor_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  odometer integer NOT NULL CHECK(odometer>=0),
  fuel integer NOT NULL CHECK(fuel BETWEEN 0 AND 100),
  notes text NOT NULL,
  exception text NOT NULL,
  PRIMARY KEY (booking_id,vehicle_id,phase),
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(agency_id,vehicle_id) REFERENCES vehicles(agency_id,id),
  FOREIGN KEY(agency_id,actor_id) REFERENCES staff(agency_id,id)
);
