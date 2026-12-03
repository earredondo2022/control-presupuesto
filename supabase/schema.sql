-- Etapa 2: sincronizar entre dispositivos con Supabase (Postgres).
-- Ejecutar en Supabase > SQL Editor. Cada fila pertenece a un usuario (auth.users)
-- y las políticas RLS impiden que alguien más lea tus datos.

create table if not exists cuentas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  nombre text not null,
  es_cuenta_sueldo boolean not null default false,
  saldo_inicial bigint not null default 0,
  creado_en timestamptz not null default now()
);

create table if not exists categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  nombre text not null,
  unique (user_id, nombre)
);

create table if not exists gastos_fijos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  nombre text not null,
  monto_aproximado bigint not null default 0,
  dia_del_mes smallint not null check (dia_del_mes between 1 and 31),
  cuenta_id uuid references cuentas on delete set null,
  categoria text not null
);

create table if not exists movimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  fecha date not null,
  tipo text not null check (tipo in ('gasto', 'ingreso')),
  monto bigint not null check (monto > 0),
  cuenta_id uuid references cuentas on delete set null,
  categoria text not null,
  descripcion text not null default '',
  gasto_fijo_id uuid references gastos_fijos on delete set null,
  texto_original text,
  creado_en timestamptz not null default now()
);

create index if not exists movimientos_user_fecha on movimientos (user_id, fecha desc);

alter table cuentas enable row level security;
alter table categorias enable row level security;
alter table gastos_fijos enable row level security;
alter table movimientos enable row level security;

create policy "dueño" on cuentas for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dueño" on categorias for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dueño" on gastos_fijos for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dueño" on movimientos for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
