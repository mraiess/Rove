ALTER TABLE trip_requests
  ADD COLUMN change_kind text CHECK(change_kind IN ('pickup','extension')),
  ADD COLUMN desired timestamptz,
  ADD COLUMN based_on integer,
  ADD COLUMN decision text CHECK(decision IN ('approved','declined','withdrawn')),
  ADD COLUMN result_revision integer,
  ADD FOREIGN KEY(booking_id,based_on) REFERENCES agreements(booking_id,revision),
  ADD FOREIGN KEY(booking_id,result_revision) REFERENCES agreements(booking_id,revision),
  ADD CHECK((change_kind IS NULL AND desired IS NULL AND based_on IS NULL AND decision IS NULL)
    OR (change_kind IS NOT NULL AND desired IS NOT NULL AND based_on IS NOT NULL AND inspection_id IS NULL)),
  ADD CHECK((decision IS NOT DISTINCT FROM 'approved') = (result_revision IS NOT NULL));
CREATE UNIQUE INDEX one_open_schedule_change ON trip_requests(booking_id)
  WHERE change_kind IS NOT NULL AND decision IS NULL;
