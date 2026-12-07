-- Save the subject, tags, and explicitly edited locations in one transaction.
create or replace function public.save_subject_with_locations(
  p_subject_id text,
  p_fields jsonb,
  p_tags text[],
  p_locations jsonb,
  p_create boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if pg_catalog.jsonb_typeof(p_locations) is distinct from 'array' then
    raise exception 'Locations payload must be a JSON array.';
  end if;

  -- Saving the parent first also serializes location replacements for the same subject.
  perform public.save_card('subject', p_subject_id, p_fields - 'location', p_tags, p_create);

  if pg_catalog.jsonb_array_length(p_locations) > 0 and not exists (
    select 1 from public.subjects where id = p_subject_id and kind = 'place'
  ) then
    raise exception 'Only places can have locations.';
  end if;

  perform public.sync_place_locations(p_subject_id, p_locations);
end;
$$;

revoke all on function public.save_subject_with_locations(text, jsonb, text[], jsonb, boolean)
  from public, anon;
grant execute on function public.save_subject_with_locations(text, jsonb, text[], jsonb, boolean)
  to authenticated;
