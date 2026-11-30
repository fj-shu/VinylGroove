-- Apply in the Supabase SQL editor. Access is exclusively through the application server.
create table if not exists public.vg_cities (
  id text primary key, name text not null, country text not null, continent text not null
);
create table if not exists public.vg_shops (
  id text primary key, draft_revision_id uuid, published_revision_id uuid,
  archived boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.vg_shop_revisions (
  id uuid primary key default gen_random_uuid(), shop_id text not null references public.vg_shops(id),
  name text not null check (length(trim(name)) between 1 and 120),
  city_id text not null references public.vg_cities(id), description text not null,
  genres text[] not null check (cardinality(genres) between 1 and 12),
  created_at timestamptz not null default now()
);
create table if not exists public.vg_external_metadata_cache (
  cache_key text primary key, provider text not null check (provider in ('seed','discogs')),
  data jsonb not null, fetched_at timestamptz not null default now(), expires_at timestamptz,
  check (provider = 'seed' or (expires_at is not null and expires_at <= fetched_at + interval '6 hours'))
);
create table if not exists public.vg_albums (
  id text primary key, fingerprint text not null unique, track_key text not null,
  source_kind text not null check (source_kind in ('seed','discogs')),
  source_type text check (source_type in ('master','release')), source_id bigint,
  cache_key text not null references public.vg_external_metadata_cache(cache_key),
  ever_published boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.vg_shop_albums (
  revision_id uuid not null references public.vg_shop_revisions(id),
  album_id text not null references public.vg_albums(id), genre text not null,
  position integer not null check (position >= 0), note text not null default '',
  primary key (revision_id, album_id), unique (revision_id, position)
);
create table if not exists public.vg_spotify_links (
  album_id text primary key references public.vg_albums(id), spotify_album_id text not null check (spotify_album_id ~ '^[a-zA-Z0-9]{22}$'),
  status text not null check (status in ('confirmed','needs_review')), track_key text not null,
  verified_at timestamptz not null default now()
);
create index if not exists vg_revisions_shop on public.vg_shop_revisions(shop_id);
create index if not exists vg_shop_album_lookup on public.vg_shop_albums(album_id);

create or replace function public.vg_album_rows(ids text[], public_only boolean default true)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'fingerprint', a.fingerprint, 'track_key', a.track_key,
    'source_kind', a.source_kind, 'source_type', a.source_type, 'source_id', a.source_id,
    'ever_published', a.ever_published, 'cached_metadata', c.data, 'expires_at', c.expires_at,
    'spotify', case when l.album_id is null then null else jsonb_build_object(
      'album_id', l.spotify_album_id, 'status', l.status, 'verified_at', l.verified_at) end
  ) order by a.created_at desc, a.id), '[]'::jsonb)
  from vg_albums a join vg_external_metadata_cache c on c.cache_key = a.cache_key
  left join vg_spotify_links l on l.album_id = a.id
  where (ids is null or a.id = any(ids)) and (not public_only or a.ever_published)
$$;

create or replace function public.vg_shop_document(shop_id text, use_draft boolean default false)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare s vg_shops; r vg_shop_revisions; entries jsonb; album_ids text[];
begin
  select * into s from vg_shops where id = shop_id;
  if not found then return null; end if;
  select * into r from vg_shop_revisions where id = case when use_draft then s.draft_revision_id else s.published_revision_id end;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('albumId',album_id,'genre',genre,'note',note) order by position),'[]'::jsonb), array_agg(album_id order by position)
    into entries, album_ids from vg_shop_albums where revision_id = r.id;
  return jsonb_build_object('id',s.id,'revisionId',r.id,'published',s.published_revision_id is not null,
    'archived',s.archived,'draft',jsonb_build_object('id',s.id,'name',r.name,'cityId',r.city_id,'description',r.description,'genres',to_jsonb(r.genres),'entries',entries),
    'albums',case when album_ids is null then '[]'::jsonb else vg_album_rows(album_ids, not use_draft) end);
end $$;

create or replace function public.vg_upsert_album(item jsonb, seed boolean default false)
returns text language plpgsql set search_path = public, pg_temp as $$
declare v_album_id text; cache_id text; key text := md5(item->>'identity'); tracks_key text := md5(item->>'trackKey');
begin
  if seed and exists(select 1 from vg_albums where id=item->>'id') then return item->>'id'; end if;
  select id into v_album_id from vg_albums where fingerprint=key or
    (not seed and source_kind='discogs' and source_type=item->>'sourceType' and source_id=(item->>'sourceId')::bigint)
    order by created_at limit 1;
  v_album_id := coalesce(v_album_id, item->>'id', 'album.' || gen_random_uuid()::text);
  cache_id := case when seed then 'seed:'||v_album_id else 'discogs:'||(item->>'sourceType')||':'||(item->>'sourceId') end;
  insert into vg_external_metadata_cache(cache_key,provider,data,expires_at) values
    (cache_id,case when seed then 'seed' else 'discogs' end,item->'metadata',case when seed then null else now()+interval '5 hours' end)
    on conflict(cache_key) do update set data=excluded.data,fetched_at=now(),expires_at=excluded.expires_at;
  insert into vg_albums(id,fingerprint,track_key,source_kind,source_type,source_id,cache_key) values
    (v_album_id,key,tracks_key,case when seed then 'seed' else 'discogs' end,item->>'sourceType',(item->>'sourceId')::bigint,cache_id)
    on conflict(id) do update set track_key=excluded.track_key,source_kind=excluded.source_kind,
      source_type=excluded.source_type,source_id=excluded.source_id,cache_key=excluded.cache_key;
  update vg_spotify_links set status='needs_review' where vg_spotify_links.album_id=v_album_id and track_key<>tracks_key;
  return v_album_id;
end $$;

create or replace function public.vg_catalog(action text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare sid text; rid uuid; doc jsonb; item jsonb; pos integer := 0; aid text; ids text[];
begin
  if action='cities' then
    return coalesce((select jsonb_agg(to_jsonb(c) order by c.country,c.name) from vg_cities c),'[]'::jsonb);
  elsif action='public_shops' then
    return jsonb_build_object('legacyManaged',exists(select 1 from vg_shops where id='tokyo~dragongroove'),
      'shops',coalesce((select jsonb_agg((vg_shop_document(s.id,false) - 'albums') order by r.name) from vg_shops s
        join vg_shop_revisions r on r.id=s.published_revision_id join vg_cities c on c.id=r.city_id where not s.archived and (r.city_id=payload->>'cityId' or (payload->>'cityId' is null and c.country=payload->>'country'))),'[]'::jsonb));
  elsif action='public_shop' then return vg_shop_document(payload->>'id',false);
  elsif action='public_albums' then
    select array_agg(value) into ids from jsonb_array_elements_text(payload->'ids');
    if ids is null then return '[]'::jsonb; end if;
    return vg_album_rows(ids,true);
  elsif action='admin_shops' then
    return coalesce((select jsonb_agg(vg_shop_document(s.id,true) order by s.created_at desc) from vg_shops s),'[]'::jsonb);
  elsif action='admin_shop' then return vg_shop_document(payload->>'id',true);
  elsif action='admin_albums' then return vg_album_rows(null,false);
  elsif action='save_shop' then
    sid := payload->>'id';
    if sid is null then sid := 'shop.'||gen_random_uuid()::text; insert into vg_shops(id) values(sid);
    elsif not exists(select 1 from vg_shops where id=sid) then raise exception 'Shop not found'; end if;
    perform 1 from vg_shops where id=sid for update;
    insert into vg_shop_revisions(shop_id,name,city_id,description,genres) values
      (sid,payload->>'name',payload->>'cityId',payload->>'description',array(select jsonb_array_elements_text(payload->'genres')))
      returning id into rid;
    for item in select value from jsonb_array_elements(payload->'entries') loop
      if not (payload->'genres' ? (item->>'genre')) then raise exception 'Album genre is not in the shop'; end if;
      insert into vg_shop_albums(revision_id,album_id,genre,position,note) values(rid,item->>'albumId',item->>'genre',pos,coalesce(item->>'note',''));
      pos := pos+1;
    end loop;
    update vg_shops set draft_revision_id=rid where id=sid;
    return vg_shop_document(sid,true);
  elsif action='publish_shop' then
    sid:=payload->>'id';
    select draft_revision_id into rid from vg_shops where id=sid for update;
    if rid is null then raise exception 'Shop not found'; end if;
    if not exists(select 1 from vg_shop_albums where revision_id=rid) then raise exception 'Add at least one album before publishing'; end if;
    if exists(select 1 from vg_shop_albums sa join vg_albums a on a.id=sa.album_id join vg_external_metadata_cache c on c.cache_key=a.cache_key
      where sa.revision_id=rid and c.provider<>'seed' and c.expires_at<=now()) then raise exception 'Refresh unavailable album metadata before publishing'; end if;
    update vg_albums set ever_published=true where id in(select album_id from vg_shop_albums where revision_id=rid);
    update vg_shops set published_revision_id=rid,archived=false where id=sid;
    return vg_shop_document(sid,true);
  elsif action='archive_shop' then
    update vg_shops set archived=true where id=payload->>'id';
    return to_jsonb(found);
  elsif action='import_album' then
    aid:=vg_upsert_album(payload,false);
    return vg_album_rows(array[aid],false)->0;
  elsif action='refresh_cache' then
    aid:=payload->>'id';
    update vg_external_metadata_cache set data=payload->'metadata',fetched_at=now(),expires_at=now()+interval '5 hours'
      where cache_key=(select cache_key from vg_albums where id=aid) and provider='discogs';
    update vg_albums set track_key=md5(payload->>'trackKey') where id=aid;
    update vg_spotify_links set status='needs_review' where album_id=aid and track_key<>md5(payload->>'trackKey');
    return vg_album_rows(array[aid],false)->0;
  elsif action='confirm_spotify' then
    aid:=payload->>'id';
    perform 1 from vg_albums where id=aid for update;
    if not exists(select 1 from vg_albums where id=aid and track_key=payload->>'trackKey') then raise exception 'Album changed; refresh and compare the tracks again'; end if;
    insert into vg_spotify_links(album_id,spotify_album_id,status,track_key) values(aid,payload->>'spotifyId','confirmed',payload->>'trackKey')
      on conflict(album_id) do update set spotify_album_id=excluded.spotify_album_id,status='confirmed',track_key=excluded.track_key,verified_at=now();
    return vg_album_rows(array[aid],false)->0;
  elsif action='seed' then
    for item in select value from jsonb_array_elements(payload->'cities') loop
      insert into vg_cities(id,name,country,continent) values(item->>'id',item->>'name',item->>'country',item->>'continent') on conflict(id) do nothing;
    end loop;
    if exists(select 1 from vg_shops where id='tokyo~dragongroove') then return jsonb_build_object('initialized',true); end if;
    for item in select value from jsonb_array_elements(payload->'albums') loop perform vg_upsert_album(item,true); end loop;
    insert into vg_shops(id) values('tokyo~dragongroove');
    doc:=vg_catalog('save_shop',payload->'shop');
    doc:=vg_catalog('publish_shop',jsonb_build_object('id','tokyo~dragongroove'));
    return jsonb_build_object('initialized',true);
  end if;
  raise exception 'Unknown catalog operation';
end $$;

alter table public.vg_cities enable row level security;
alter table public.vg_shops enable row level security;
alter table public.vg_shop_revisions enable row level security;
alter table public.vg_albums enable row level security;
alter table public.vg_shop_albums enable row level security;
alter table public.vg_spotify_links enable row level security;
alter table public.vg_external_metadata_cache enable row level security;
revoke all on public.vg_cities,public.vg_shops,public.vg_shop_revisions,public.vg_albums,public.vg_shop_albums,public.vg_spotify_links,public.vg_external_metadata_cache from public,anon,authenticated;
grant all on public.vg_cities,public.vg_shops,public.vg_shop_revisions,public.vg_albums,public.vg_shop_albums,public.vg_spotify_links,public.vg_external_metadata_cache to service_role;
revoke all on function public.vg_album_rows(text[],boolean),public.vg_shop_document(text,boolean),public.vg_upsert_album(jsonb,boolean),public.vg_catalog(text,jsonb) from public,anon,authenticated;
grant execute on function public.vg_album_rows(text[],boolean),public.vg_shop_document(text,boolean),public.vg_upsert_album(jsonb,boolean),public.vg_catalog(text,jsonb) to service_role;
grant usage on schema public to service_role;
notify pgrst, 'reload schema';
