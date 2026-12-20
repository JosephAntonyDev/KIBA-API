CREATE INDEX IF NOT EXISTS public_list ON resources(collection)
 WHERE collection='events' AND json_extract(body,'$.visibility')='public';
