-- Lets an iPhone Shortcut add your daily steps, and nothing else.
-- Run once in Supabase: SQL Editor > New query > paste > Run.
--
-- The Shortcut sends a long secret key that the phone app made for you. This finds whose key it is and
-- saves today's steps for that person. It can't read or change anything else, and a wrong key does nothing.
-- To close it again, run:  drop function public.steps_save(text, text);

create or replace function public.steps_save(key text, steps text) returns text
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  owner_id uuid;
  zone text;
  today text;
  digits text := regexp_replace(steps_save.steps, '[,\s]', '', 'g');       -- "5,432" is fine too
  n integer;
begin
  if length(steps_save.key) >= 32 then
    select r.user_id into owner_id from public.assistant_records r
    where r.collection = 'kv' and r.key = 'steps_key' and not r.deleted and r.value = to_jsonb(regexp_replace(steps_save.key, '\s', '', 'g'));
  end if;
  if owner_id is null then
    return 'Not saved: the key is wrong. Copy it again from the app.';
  end if;
  if digits is null or digits !~ '^\d{1,6}(\.\d+)?$' or digits::numeric > 100000 then
    return 'Not saved: no step count arrived. Check the steps field in the Shortcut.';
  end if;
  n := round(digits::numeric);

  -- The phone app saves the time zone it is using, so both agree on which day it is.
  select coalesce(
    (select r.value #>> '{}' from public.assistant_records r
      where r.user_id = owner_id and r.collection = 'kv' and r.key = 'steps_zone' and not r.deleted),
    (select r.value ->> 'timezone' from public.assistant_records r
      where r.user_id = owner_id and r.collection = 'kv' and r.key = 'settings' and not r.deleted),
    'America/Vancouver') into zone;
  today := to_char(now() at time zone zone, 'YYYY-MM-DD');

  -- A day's steps only go up, so a smaller number (the phone was locked, say) never replaces a bigger one.
  insert into public.assistant_records as r (user_id, collection, key, value, deleted)
  values (owner_id, 'kv', 'steps_' || today, to_jsonb(n), false)
  on conflict (user_id, collection, key) do update set value = excluded.value, deleted = false
    where r.deleted or jsonb_typeof(r.value) <> 'number' or (r.value #>> '{}')::numeric < n;
  select r.value #>> '{}' into digits from public.assistant_records r
    where r.user_id = owner_id and r.collection = 'kv' and r.key = 'steps_' || today;
  return 'Saved: ' || digits || ' steps today.';
end $$;

revoke all on function public.steps_save(text, text) from public;
grant execute on function public.steps_save(text, text) to anon, authenticated;
notify pgrst, 'reload schema';
