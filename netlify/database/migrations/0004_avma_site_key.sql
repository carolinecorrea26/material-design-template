DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM portal_sites WHERE site_key = 'avma') THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM portal_sites WHERE site_key = 'avmalifetrust') THEN
    RAISE EXCEPTION 'Both the former and current AVMA Site keys exist. Resolve their records before renaming.';
  END IF;

  INSERT INTO portal_sites (site_key, hosting_association_id, identity, active, migration_stage, migration_status)
  SELECT 'avmalifetrust', hosting_association_id,
    identity || '{"id":"avmalifetrust","key":"avmalifetrust"}'::jsonb,
    active, migration_stage, migration_status
  FROM portal_sites WHERE site_key = 'avma';

  UPDATE portal_user_sites SET site_key = 'avmalifetrust' WHERE site_key = 'avma';
  UPDATE portal_site_drafts SET site_key = 'avmalifetrust' WHERE site_key = 'avma';
  UPDATE portal_applicant_workflow SET site_key = 'avmalifetrust' WHERE site_key = 'avma';
  UPDATE portal_applications
  SET site_key = 'avmalifetrust', record = record || '{"siteId":"avmalifetrust","siteKey":"avmalifetrust"}'::jsonb
  WHERE site_key = 'avma';
  DELETE FROM portal_sites WHERE site_key = 'avma';
END $$;
