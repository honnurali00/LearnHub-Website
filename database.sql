-- LEARNHUB DATABASE UPDATE
-- Run this in Supabase SQL Editor for the existing LearnHub project.
-- This keeps the existing profiles and enrollments tables.

-- 1. Add email to profiles so admin/mentor dashboards can display account email.
alter table public.profiles add column if not exists email text;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and (p.email is null or p.email = '');

-- 2. Keep profile email in sync for future sign-ups.
create or replace function public.learnhub_sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists learnhub_sync_email on auth.users;
create trigger learnhub_sync_email
after insert or update of email on auth.users
for each row execute procedure public.learnhub_sync_profile_email();

-- 3. Course schedule and announcement table.
create table if not exists public.courses (
  course_name text primary key,
  start_at timestamptz null,
  end_at timestamptz null,
  announcement text null,
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.courses (course_name) values
  ('HTML and CSS'),
  ('Python Programming'),
  ('Java Programming')
on conflict (course_name) do nothing;

-- 4. Helpful enrollment uniqueness rule (prevents duplicate enrollment).
-- If duplicate rows already exist, remove duplicates manually before enabling this index.
create unique index if not exists enrollments_one_per_student_course
on public.enrollments (student_id, course_name);

-- 5. Enable RLS.
alter table public.profiles enable row level security;
alter table public.enrollments enable row level security;
alter table public.courses enable row level security;

-- 6. Role helper. This reads the signed-in user's role securely.
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$;

grant execute on function public.get_my_role() to authenticated;

-- 7. Profiles: users can read their own profile; mentors can read student profiles;
-- admins can read all profiles. No public role assignment is allowed here.
drop policy if exists "learnhub_profiles_read" on public.profiles;
create policy "learnhub_profiles_read" on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.get_my_role() = 'admin'
  or (public.get_my_role() = 'mentor' and role = 'student')
);

drop policy if exists "learnhub_profiles_insert_self_student" on public.profiles;
create policy "learnhub_profiles_insert_self_student" on public.profiles
for insert to authenticated
with check (id = auth.uid() and role = 'student');

drop policy if exists "learnhub_profiles_update_admin" on public.profiles;
create policy "learnhub_profiles_update_admin" on public.profiles
for update to authenticated
using (public.get_my_role() = 'admin')
with check (public.get_my_role() = 'admin');

-- 8. Enrollments: students see their own; mentors/admins see all.
drop policy if exists "learnhub_enrollments_read" on public.enrollments;
create policy "learnhub_enrollments_read" on public.enrollments
for select to authenticated
using (
  student_id = auth.uid()
  or public.get_my_role() in ('mentor', 'admin')
);

drop policy if exists "learnhub_students_enroll_self" on public.enrollments;
create policy "learnhub_students_enroll_self" on public.enrollments
for insert to authenticated
with check (student_id = auth.uid() and public.get_my_role() = 'student');

drop policy if exists "learnhub_admin_manage_enrollments" on public.enrollments;
create policy "learnhub_admin_manage_enrollments" on public.enrollments
for all to authenticated
using (public.get_my_role() = 'admin')
with check (public.get_my_role() = 'admin');

-- 9. Courses: signed-in users can read schedules; only mentors/admins can update.
drop policy if exists "learnhub_courses_read" on public.courses;
create policy "learnhub_courses_read" on public.courses
for select to authenticated
using (true);

drop policy if exists "learnhub_mentor_update_courses" on public.courses;
create policy "learnhub_mentor_update_courses" on public.courses
for update to authenticated
using (public.get_my_role() in ('mentor', 'admin'))
with check (public.get_my_role() in ('mentor', 'admin'));

-- 10. Grant table access to authenticated users (RLS still controls rows).
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.enrollments to authenticated;
grant select, update on public.courses to authenticated;
