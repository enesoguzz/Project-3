-- Doktrinoloji: üyelik, yazı ve yetki kuralları.
-- Okuma herkese açıktır. Üyelik talebi yönetici onayıyla hesaba dönüşür. Üyeler yalnızca kendi yazılarını
-- yazıp onaya gönderir; yayımlama ve geri kalan her şey yöneticinindir. Kurallar burada, veritabanında uygulanır.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
grant usage on schema private to anon, authenticated;

/* ---------- tablolar ---------- */
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null check (char_length(full_name) between 1 and 80),
  title text not null default '' check (char_length(title) <= 120),
  reason text not null default '' check (char_length(reason) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table public.authors (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 80),
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  role text not null default '' check (char_length(role) <= 120),
  color text not null default '#1a2ad1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  bio text not null default '' check (char_length(bio) <= 1000),
  photo text not null default '' check (char_length(photo) <= 500)
);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 200),
  dek text not null default '' check (char_length(dek) <= 500),
  cat text not null default '' check (char_length(cat) <= 60),
  author text not null references public.authors (id) on update cascade,
  date date not null default current_date,
  minutes integer not null default 1 check (minutes between 1 and 60),
  engine text not null default '' check (char_length(engine) <= 200),
  cover text not null default '' check (char_length(cover) <= 500),
  body text not null default '' check (char_length(body) <= 80000),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'returned', 'published')),
  review_note text not null default '' check (char_length(review_note) <= 1000),
  featured boolean not null default false,
  sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (cover <> '' and body <> ''))
);
create index articles_author_idx on public.articles (author);
create index articles_status_date_idx on public.articles (status, date desc);

create table public.settings (
  id boolean primary key default true check (id),
  title text not null default 'Doktrinoloji',
  tagline text not null default '',
  url text not null default '',
  categories text[] not null default '{}'
);

/* ---------- yetki yardımcıları ---------- */
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'approved')
$$;

create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'approved')
$$;

-- Giriş yapan onaylı üyenin yazar kimliği (yoksa null)
create function private.my_author() returns text
language sql stable security definer set search_path = '' as $$
  select a.id from public.authors a join public.profiles p on p.id = a.user_id
  where p.id = (select auth.uid()) and p.status = 'approved'
$$;

create function private.slugify(t text) returns text
language sql immutable set search_path = '' as $$
  select trim(both '-' from left(regexp_replace(lower(translate(t, 'ÇĞİIÖŞÜçğıöşüâîûÂÎÛ', 'cgiiosucgiosuaiuaiu')), '[^a-z0-9]+', '-', 'g'), 60))
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_admin(), private.is_member(), private.my_author() to anon, authenticated;

/* ---------- üyelik talebi: her yeni hesap "beklemede" başlar ---------- */
create function private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, title, reason)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 80), ''), 'İsimsiz'),
    coalesce(left(trim(new.raw_user_meta_data ->> 'title'), 120), ''),
    coalesce(left(trim(new.raw_user_meta_data ->> 'reason'), 1000), '')
  );
  return new;
end $$;

create trigger on_signup after insert on auth.users
  for each row execute function private.on_signup();

/* ---------- yazı koruması ---------- */
create function private.guard_article() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  -- Üye; öne çıkarma, örnek etiketi, tarih ve editör notu gibi yönetici alanlarını değiştiremez.
  if auth.uid() is not null and not private.is_admin() then
    if tg_op = 'UPDATE' then
      new.featured := old.featured;
      new.sample := old.sample;
      new.date := old.date;
      new.review_note := old.review_note;
    else
      new.featured := false;
      new.sample := false;
      new.date := current_date;
      new.review_note := '';
    end if;
  end if;
  if new.status in ('submitted', 'published') then
    new.review_note := '';
  end if;
  return new;
end $$;

create trigger guard_article before insert or update on public.articles
  for each row execute function private.guard_article();

/* ---------- satır düzeyi güvenlik ---------- */
alter table public.profiles enable row level security;
alter table public.authors enable row level security;
alter table public.articles enable row level security;
alter table public.settings enable row level security;

revoke all on public.profiles, public.authors, public.articles, public.settings from anon, authenticated;
grant select (id, name, role, color, bio, photo) on public.authors to anon;
grant select on public.articles, public.settings to anon;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.authors, public.articles to authenticated;
grant select, update on public.settings to authenticated;

create policy "kendi profili ya da yönetici" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy "yayında yazısı olan yazarlar herkese açık" on public.authors for select to anon, authenticated
  using (exists (select 1 from public.articles a where a.author = authors.id and a.status = 'published'));
create policy "kendi yazar kaydı ya da yönetici" on public.authors for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "yazarları yönetici ekler" on public.authors for insert to authenticated
  with check ((select private.is_admin()));
create policy "yazarları yönetici düzenler" on public.authors for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "yazarları yönetici siler" on public.authors for delete to authenticated
  using ((select private.is_admin()));

create policy "yayındaki yazılar herkese açık" on public.articles for select to anon, authenticated
  using (status = 'published');
create policy "kendi yazıları ya da yönetici" on public.articles for select to authenticated
  using (author = (select private.my_author()) or (select private.is_admin()));
create policy "üye kendi adına yazar" on public.articles for insert to authenticated
  with check ((author = (select private.my_author()) and status in ('draft', 'submitted')) or (select private.is_admin()));
create policy "üye yayında olmayan yazısını düzenler" on public.articles for update to authenticated
  using ((author = (select private.my_author()) and status <> 'published') or (select private.is_admin()))
  with check ((author = (select private.my_author()) and status in ('draft', 'submitted')) or (select private.is_admin()));
create policy "üye yayında olmayan yazısını siler" on public.articles for delete to authenticated
  using ((author = (select private.my_author()) and status <> 'published') or (select private.is_admin()));

create policy "ayarlar herkese açık" on public.settings for select to anon, authenticated using (true);
create policy "ayarları yönetici değiştirir" on public.settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

/* ---------- yönetici işlemleri ---------- */
create function private.require_admin_over(target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Bu işlem için yönetici olmalısınız.' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'Kendi hesabınızda bu işlemi yapamazsınız.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'Üye bulunamadı.' using errcode = 'P0001';
  end if;
end $$;

-- Onaylanan üyeye bir yazar kaydı açar.
create function private.ensure_author(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; base text; k text; n int := 1;
begin
  if exists (select 1 from public.authors where user_id = target) then return; end if;
  select * into p from public.profiles where id = target;
  base := coalesce(nullif(private.slugify(p.full_name), ''), 'yazar');
  k := base;
  while exists (select 1 from public.authors where id = k) loop
    n := n + 1;
    k := base || '-' || n;
  end loop;
  insert into public.authors (id, user_id, name, role) values (k, target, p.full_name, p.title);
end $$;

create function public.set_member_status(target uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin_over(target);
  if new_status not in ('approved', 'rejected', 'suspended') then
    raise exception 'Geçersiz durum.' using errcode = 'P0001';
  end if;
  update public.profiles set status = new_status, decided_at = now(),
    role = case when new_status = 'approved' then role else 'member' end
  where id = target;
  if new_status = 'approved' then perform private.ensure_author(target); end if;
end $$;

create function public.set_member_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin_over(target);
  update public.profiles set role = new_role where id = target and status = 'approved';
  if not found then
    raise exception 'Yalnızca onaylı üyelerin yetkisi değiştirilebilir.' using errcode = 'P0001';
  end if;
end $$;

-- Hesabı siler. Yayındaki yazılar yazar adıyla kalır, yayımlanmamış yazılar silinir.
create function public.remove_member(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform private.require_admin_over(target);
  select id into k from public.authors where user_id = target;
  delete from public.articles where author = k and status <> 'published';
  delete from public.authors where id = k and not exists (select 1 from public.articles where author = k);
  delete from auth.users where id = target;
end $$;

-- Şifresini unutan üyeye geçici şifre verir ve açık oturumlarını kapatır.
create function public.set_member_password(target uuid, new_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin_over(target);
  if char_length(new_password) < 10 or char_length(new_password) > 72 then
    raise exception 'Şifre 10 ile 72 karakter arasında olmalı.' using errcode = 'P0001';
  end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now()
  where id = target;
  delete from auth.sessions where user_id = target;
end $$;

-- Sitenin tek istekte okuduğu herkese açık içerik (gövdeler hariç).
create function public.public_site() returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'site', (select json_build_object('title', s.title, 'tagline', s.tagline, 'url', s.url, 'categories', s.categories,
      'authors', coalesce((select json_object_agg(a.id, json_build_object('name', a.name, 'role', a.role, 'color', a.color, 'bio', a.bio, 'photo', a.photo) order by a.name)
        from public.authors a where exists (select 1 from public.articles x where x.author = a.id and x.status = 'published')), '{}'::json))
      from public.settings s),
    'articles', coalesce((select json_agg(json_build_object('slug', r.slug, 'title', r.title, 'dek', r.dek, 'cat', r.cat, 'author', r.author, 'date', r.date,
        'minutes', r.minutes, 'engine', r.engine, 'cover', r.cover, 'status', r.status, 'featured', r.featured, 'sample', r.sample) order by r.date desc, r.created_at desc)
      from public.articles r where r.status = 'published'), '[]'::json))
$$;

revoke execute on all functions in schema private from public;
revoke execute on function public.set_member_status(uuid, text), public.set_member_role(uuid, text), public.remove_member(uuid),
  public.set_member_password(uuid, text), public.public_site() from public, anon, authenticated;
grant execute on function public.set_member_status(uuid, text), public.set_member_role(uuid, text), public.remove_member(uuid),
  public.set_member_password(uuid, text) to authenticated;
grant execute on function public.public_site() to anon, authenticated;

/* ---------- görseller ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "onaylı üye kendi klasörüne yükler" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (select private.is_member()) and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "yönetici görselleri yönetir" on storage.objects for all to authenticated
  using (bucket_id = 'media' and (select private.is_admin())) with check (bucket_id = 'media' and (select private.is_admin()));
