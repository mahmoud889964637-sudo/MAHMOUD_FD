-- MAHMOUD_FD: تحويل حسابات المنصة إلى رقم موبايل + كلمة مرور
-- شغّل هذا الملف مرة واحدة في Supabase > SQL Editor.
alter table public.profiles add column if not exists phone text;
create unique index if not exists profiles_phone_unique
  on public.profiles(phone) where phone is not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'طالب جديد'),
    nullif(new.phone, '')
  )
  on conflict (id) do update
    set phone = excluded.phone,
        full_name = excluded.full_name;
  return new;
end;
$$;

-- ملاحظة: لا تغيّر أدوار المستخدمين الحاليين هنا.
