-- The booking is option zero. Other options belong to one immutable offer revision.
CREATE TABLE quote_options (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  revision integer NOT NULL,
  choice smallint NOT NULL CHECK (choice BETWEEN 1 AND 3),
  vehicle_id uuid NOT NULL,
  terms jsonb NOT NULL,
  PRIMARY KEY (booking_id,revision,choice),
  UNIQUE (booking_id,revision,vehicle_id),
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(booking_id,revision) REFERENCES agreements(booking_id,revision),
  FOREIGN KEY(agency_id,vehicle_id) REFERENCES vehicles(agency_id,id)
);
ALTER TABLE trip_acceptances ADD COLUMN choice smallint NOT NULL DEFAULT 0 CHECK(choice BETWEEN 0 AND 3);
