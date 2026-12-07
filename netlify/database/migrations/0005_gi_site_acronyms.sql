DO $$
DECLARE
  former_key text;
  current_key text;
BEGIN
  FOR former_key, current_key IN VALUES ('ama-gi', 'amagi'), ('waepa-gi', 'waepagi') LOOP
    UPDATE portal_template_drafts AS draft
    SET changes = (
      SELECT jsonb_agg(CASE WHEN edit->>'site' = former_key THEN edit || jsonb_build_object('site', current_key) ELSE edit END ORDER BY position)
      FROM jsonb_array_elements(draft.changes) WITH ORDINALITY AS edits(edit, position)
    )
    WHERE draft.changes @> jsonb_build_array(jsonb_build_object('site', former_key));

    IF NOT EXISTS (SELECT 1 FROM portal_sites WHERE site_key = former_key) THEN
      CONTINUE;
    END IF;
    IF EXISTS (SELECT 1 FROM portal_sites WHERE site_key = current_key) THEN
      RAISE EXCEPTION 'Both Site keys % and % exist. Resolve their records before renaming.', former_key, current_key;
    END IF;

    INSERT INTO portal_sites (site_key, hosting_association_id, identity, active, migration_stage, migration_status)
    SELECT current_key, hosting_association_id, identity || jsonb_build_object('id', current_key, 'key', current_key),
      active, migration_stage, migration_status
    FROM portal_sites WHERE site_key = former_key;

    UPDATE portal_user_sites SET site_key = current_key WHERE site_key = former_key;
    UPDATE portal_site_drafts SET site_key = current_key WHERE site_key = former_key;
    UPDATE portal_applicant_workflow SET site_key = current_key WHERE site_key = former_key;
    UPDATE portal_applications
    SET site_key = current_key, record = record || jsonb_build_object('siteId', current_key, 'siteKey', current_key)
    WHERE site_key = former_key;
    DELETE FROM portal_sites WHERE site_key = former_key;
  END LOOP;
END $$;
