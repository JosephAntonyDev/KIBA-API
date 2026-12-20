CREATE INDEX IF NOT EXISTS public_id ON resources(id)
 WHERE collection='events' AND json_extract(body,'$.visibility')='public';
