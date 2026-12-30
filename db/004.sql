CREATE TABLE trip_grants (
  agency_id uuid NOT NULL,
  booking_id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id)
);

CREATE TABLE trip_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  request_key uuid NOT NULL,
  message text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  answer text,
  responder uuid,
  replied_at timestamptz,
  UNIQUE(booking_id,request_key),
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(agency_id,responder) REFERENCES staff(agency_id,id)
);
CREATE TABLE trip_acceptances (
  agency_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  revision integer NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(booking_id,revision),
  FOREIGN KEY(agency_id,booking_id) REFERENCES bookings(agency_id,id),
  FOREIGN KEY(booking_id,revision) REFERENCES agreements(booking_id,revision)
);
