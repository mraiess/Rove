CREATE TABLE completed_assignments (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  vehicle_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL,
  PRIMARY KEY (booking_id,vehicle_id),
  FOREIGN KEY (agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY (agency_id,vehicle_id) REFERENCES vehicles(agency_id,id),
  FOREIGN KEY (agency_id,actor_id) REFERENCES staff(agency_id,id)
);
