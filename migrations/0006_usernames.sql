CREATE UNIQUE INDEX IF NOT EXISTS profile_username
ON resources(lower(json_extract(body,'$.username')))
WHERE collection='profiles';
