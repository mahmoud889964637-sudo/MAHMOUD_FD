-- MAHMOUD_FD: مخطط قاعدة البيانات الأولي لـ Supabase
-- شغّل الملف كاملًا من Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text,
 role text not null default 'student' check (role in ('student','admin')),
 status text not null default 'pending' check (status in ('pending','approved','suspended')),
 created_at timestamptz not null default now()
);
create table if not exists public.courses (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 description text default '',
 published boolean not null default false,
 created_by uuid references public.profiles(id),
 created_at timestamptz not null default now()
);
create table if not exists public.lessons (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null,
 content text default '',
 video_url text,
 sort_order integer not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.lesson_completions (
 student_id uuid not null references public.profiles(id) on delete cascade,
 lesson_id uuid not null references public.lessons(id) on delete cascade,
 completed_at timestamptz not null default now(),
 primary key(student_id,lesson_id)
);
create table if not exists public.quizzes (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null,
 duration_minutes integer,
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.questions (
 id uuid primary key default gen_random_uuid(),
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 question_text text not null,
 options jsonb not null default '[]'::jsonb,
 sort_order integer not null default 0
);
-- مفتاح الإجابة منفصل ولا يقرأه الطالب من المتصفح.
create table if not exists public.question_answers (
 question_id uuid primary key references public.questions(id) on delete cascade,
 correct_option integer not null
);
create table if not exists public.quiz_attempts (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete cascade,
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 score integer not null default 0,
 total integer not null default 0,
 submitted_at timestamptz not null default now()
);
create table if not exists public.activation_codes (
 id uuid primary key default gen_random_uuid(),
 code_hash text unique not null,
 status text not null default 'unused' check(status in ('unused','used','disabled')),
 expires_at timestamptz,
 used_by uuid references public.profiles(id),
 created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and status='approved') $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.profiles(id,full_name)
 values(new.id, coalesce(new.raw_user_meta_data->>'full_name','طالب جديد'));
 return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_completions enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.question_answers enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.activation_codes enable row level security;

create policy "read own profile or admin" on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy "admin update profiles" on public.profiles for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "approved users read published courses" on public.courses for select to authenticated using((published and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved')) or public.is_admin());
create policy "admins manage courses" on public.courses for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "approved users read lessons" on public.lessons for select to authenticated using(public.is_admin() or (exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved') and exists(select 1 from public.courses c where c.id=course_id and c.published)));
create policy "admins manage lessons" on public.lessons for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "students read own completions" on public.lesson_completions for select to authenticated using(student_id=auth.uid() or public.is_admin());
create policy "students add own completions" on public.lesson_completions for insert to authenticated with check(student_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved'));
create policy "admins manage completions" on public.lesson_completions for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "read published quizzes" on public.quizzes for select to authenticated using(public.is_admin() or (published and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved')));
create policy "admins manage quizzes" on public.quizzes for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "read questions for published quizzes" on public.questions for select to authenticated using(public.is_admin() or exists(select 1 from public.quizzes q join public.profiles p on p.id=auth.uid() where q.id=quiz_id and q.published and p.status='approved'));
create policy "admins manage questions" on public.questions for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "admins manage answer keys" on public.question_answers for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "students read own attempts" on public.quiz_attempts for select to authenticated using(student_id=auth.uid() or public.is_admin());
create policy "students submit own attempts" on public.quiz_attempts for insert to authenticated with check(student_id=auth.uid() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='approved'));
create policy "admins read attempts" on public.quiz_attempts for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "admins manage activation codes" on public.activation_codes for all to authenticated using(public.is_admin()) with check(public.is_admin());

-- بعد إنشاء حسابك وتأكيد البريد، نفّذ السطر التالي مرة واحدة مع استبدال البريد ببريد المدير:
-- update public.profiles set role='admin', status='approved'
-- where id=(select id from auth.users where email='YOUR_ADMIN_EMAIL');
