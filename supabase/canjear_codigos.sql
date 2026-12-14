-- CyberDash 15M — Sistema de canjeo de códigos
-- Pegar TODO en Supabase → SQL Editor → New query → Run.
-- La web pública solo puede llamar a redeem_code; nadie puede leer la tabla de códigos directamente.

create extension if not exists pgcrypto;

-- 1) Códigos maestros (los crea solo el generador local con service_role)
create table if not exists public.redeem_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{4}$'),
  reward_type text not null check (reward_type in ('ship', 'upgrade', 'crystals')),
  reward_id text not null,
  amount integer not null default 1 check (amount > 0),
  max_uses integer not null default 1 check (max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  active boolean not null default true,
  expires_at timestamptz,
  label text,
  created_at timestamptz not null default now()
);

-- 2) Historial de canjeos por piloto
create table if not exists public.code_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.redeem_codes(id) on delete cascade,
  pilot_id uuid not null references auth.users(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (code_id, pilot_id)
);

-- 3) RLS: la tabla de códigos queda invisible para anon/authenticated
alter table public.redeem_codes enable row level security;
alter table public.code_redemptions enable row level security;

drop policy if exists "sin lectura directa de codigos" on public.redeem_codes;
create policy "sin lectura directa de codigos" on public.redeem_codes
  for select using (false);

drop policy if exists "pilot lee sus canjeos" on public.code_redemptions;
create policy "pilot lee sus canjeos" on public.code_redemptions
  for select using (auth.uid() = pilot_id);

revoke all on public.redeem_codes from anon, authenticated;
revoke insert, update, delete on public.code_redemptions from anon, authenticated;
grant select on public.code_redemptions to authenticated;

-- 4) Función que llama la web con la sesión del piloto
create or replace function public.redeem_code(p_code text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_digits text := regexp_replace(upper(coalesce(p_code, '')), '[^0-9]', '', 'g');
  v_code text;
  v_row public.redeem_codes%rowtype;
  v_level int;
begin
  if v_uid is null then
    return json_build_object('ok', false, 'error', 'Debes iniciar sesión como piloto para canjear.');
  end if;

  if length(v_digits) <> 16 then
    return json_build_object('ok', false, 'error', 'El código debe tener 16 dígitos (4 grupos de 4).');
  end if;

  v_code := substr(v_digits, 1, 4) || '-' || substr(v_digits, 5, 4) || '-' ||
            substr(v_digits, 9, 4) || '-' || substr(v_digits, 13, 4);

  select * into v_row
  from public.redeem_codes
  where code = v_code
  for update;

  if not found then
    return json_build_object('ok', false, 'error', 'Código no válido. Revisa los números.');
  end if;
  if not v_row.active then
    return json_build_object('ok', false, 'error', 'Este código está desactivado.');
  end if;
  if v_row.expires_at is not null and v_row.expires_at < now() then
    return json_build_object('ok', false, 'error', 'Este código ha caducado.');
  end if;
  if v_row.uses >= v_row.max_uses then
    return json_build_object('ok', false, 'error', 'Este código ya fue canjeado.');
  end if;
  if exists (
    select 1 from public.code_redemptions
    where code_id = v_row.id and pilot_id = v_uid
  ) then
    return json_build_object('ok', false, 'error', 'Ya canjeaste este código.');
  end if;

  insert into public.code_redemptions (code_id, pilot_id)
  values (v_row.id, v_uid);

  update public.redeem_codes
  set uses = uses + 1
  where id = v_row.id;

  -- Asegurar perfil (por si el piloto nunca entró al juego)
  insert into public.player_profiles (id)
  values (v_uid)
  on conflict (id) do nothing;

  -- Entregar recompensa directamente en player_profiles, que es lo que lee el juego
  if v_row.reward_type = 'ship' then
    update public.player_profiles
    set unlocked_ships = case
          when coalesce(unlocked_ships, '[]'::jsonb) ? v_row.reward_id
            then coalesce(unlocked_ships, '[]'::jsonb)
          else coalesce(unlocked_ships, '[]'::jsonb) || to_jsonb(v_row.reward_id)
        end,
        updated_at = now()
    where id = v_uid;

  elsif v_row.reward_type = 'upgrade' then
    v_level := least(5, greatest(1,
      coalesce((upgrades->>v_row.reward_id)::int, 1) + v_row.amount
    ));
    update public.player_profiles
    set upgrades = jsonb_set(
          coalesce(upgrades, '{}'::jsonb),
          array[v_row.reward_id],
          to_jsonb(v_level)::jsonb,
          true
        ),
        updated_at = now()
    where id = v_uid;

  elsif v_row.reward_type = 'crystals' then
    update public.player_profiles
    set crystals = coalesce(crystals, 0) + v_row.amount,
        updated_at = now()
    where id = v_uid;
  end if;

  return json_build_object(
    'ok', true,
    'code', v_code,
    'reward_type', v_row.reward_type,
    'reward_id', v_row.reward_id,
    'amount', v_row.amount,
    'remaining_uses', v_row.max_uses - v_row.uses - 1
  );
end;
$$;

revoke all on function public.redeem_code(text) from public, anon;
grant execute on function public.redeem_code(text) to authenticated;
