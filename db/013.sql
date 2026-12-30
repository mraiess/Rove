-- One stamp per agency. Deferred updates avoid locking the shared stamp while
-- another transaction is still acquiring fleet, booking or payment locks.
CREATE TABLE workspace_versions (
  agency_id uuid PRIMARY KEY REFERENCES agencies ON DELETE CASCADE,
  stamp uuid NOT NULL DEFAULT gen_random_uuid(),
  changed_in xid8 NOT NULL DEFAULT pg_current_xact_id()
);
INSERT INTO workspace_versions(agency_id) SELECT id FROM agencies;

CREATE FUNCTION touch_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tenant uuid;
BEGIN
  IF TG_TABLE_NAME='agencies' THEN
    tenant := NEW.id;
  ELSIF TG_OP='DELETE' THEN
    tenant := OLD.agency_id;
  ELSE
    tenant := NEW.agency_id;
  END IF;
  INSERT INTO workspace_versions(agency_id) VALUES(tenant)
  ON CONFLICT (agency_id) DO UPDATE SET stamp=excluded.stamp,changed_in=excluded.changed_in
    WHERE workspace_versions.changed_in<>excluded.changed_in;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER agency_change AFTER INSERT OR UPDATE ON agencies
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION touch_workspace();

DO $$
DECLARE source text;
BEGIN
  FOREACH source IN ARRAY ARRAY[
    'staff','invites','vehicles','bookings','activity','agreements','ledger','trip_grants',
    'trip_requests','trip_acceptances','inspection_photos','inspections','inspection_reviews',
    'completed_assignments','quote_options'
  ] LOOP
    EXECUTE format('CREATE CONSTRAINT TRIGGER workspace_change AFTER INSERT OR UPDATE OR DELETE ON %I
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION touch_workspace()',source);
  END LOOP;
END;
$$;

CREATE INDEX active_offer_expiry ON bookings(agency_id,expires_at) WHERE status IN ('quote','hold');
CREATE INDEX agency_grant_expiry ON trip_grants(agency_id,expires_at);
CREATE INDEX agency_invite_expiry ON invites(agency_id,expires_at);
