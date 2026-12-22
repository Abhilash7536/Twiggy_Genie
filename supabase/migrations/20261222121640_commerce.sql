create schema if not exists twiggy;
revoke all on schema twiggy from public;
set local search_path = twiggy, pg_catalog;

create table if not exists restaurants (
  id text primary key,
  name text not null,
  city text not null,
  cuisine text not null,
  description text not null,
  lat float8 not null, lng float8 not null,
  rating float8 not null, open_hours text not null,
  is_open boolean not null, price_band int not null
);
create index if not exists restaurant_city on restaurants(city);
create table if not exists dishes (
  id text primary key,
  restaurant_id text not null references restaurants(id),
  name text not null,
  veg_type text not null check(veg_type in ('veg','nonveg','egg')),
  jain_friendly boolean not null,
  spice_level int not null check(spice_level between 0 and 5),
  allergens text[] not null,
  price int not null check(price>0),
  prep_minutes int not null check(prep_minutes>0),
  rating float8 not null
);
create index if not exists menu on dishes(restaurant_id);

-- Profiles are keyed by the verified Supabase UUID or a fresh evaluation UUID.
create table if not exists profiles (
  user_id uuid primary key,
  full_name text not null, address text not null, city text not null,
  lat float8 not null, lng float8 not null,
  diet text not null check(diet in ('veg','nonveg','jain','eggetarian')),
  allergens text[] not null, budget int not null check(budget>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists evaluation_sessions (
  user_id uuid primary key references profiles on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null
);
create index if not exists expiry on evaluation_sessions(expires_at);
create table if not exists carts (
  user_id uuid primary key references profiles on delete cascade,
  version int not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists cart_items (
  user_id uuid references carts on delete cascade,
  dish_id text references dishes,
  quantity int not null check(quantity between 1 and 100),
  primary key(user_id,dish_id)
);
create table if not exists order_confirmations (
  user_id uuid primary key references carts on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  version int not null,
  snapshot jsonb not null,
  expires_at timestamptz not null,
  consumed boolean not null default false,
  challenged boolean not null default false
);
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  total int not null check(total>0),
  delivery jsonb not null, eta_minutes int not null,
  created_at timestamptz not null default clock_timestamp(),
  cancelled_at timestamptz,
  unique(user_id,id)
);
create index if not exists orders_time on orders(user_id,created_at desc);
create table if not exists order_items (
  order_id uuid references orders on delete cascade,
  dish_id text references dishes,
  name text not null, price int not null, quantity int not null,
  primary key(order_id,dish_id)
);
create table if not exists order_status_history (
  order_id uuid references orders on delete cascade,
  status text not null check(status in ('PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED')),
  at_time timestamptz not null,
  primary key(order_id,status)
);
create table if not exists conversations (
  user_id uuid primary key references profiles on delete cascade,
  pending jsonb
);
create table if not exists messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references conversations on delete cascade,
  role text not null check(role in ('assistant','user')),
  body text not null, created_at timestamptz not null default now()
);
create index if not exists thread on messages(user_id,id);
create or replace view user_preferences with (security_invoker=true) as
select o.user_id,i.dish_id,sum(i.quantity) as frequency from orders o
join order_items i on o.id=i.order_id
where o.cancelled_at is null group by o.user_id,i.dish_id;

-- No API grants. Non-owner roles also require a matching per-transaction identity.
do $$
declare t text;
begin
  foreach t in array array['profiles','evaluation_sessions','cart_items','carts','orders','order_confirmations','conversations','messages','order_items','order_status_history','restaurants','dishes'] loop
    execute format('alter table twiggy.%I enable row level security',t);
    execute format('drop policy if exists own on twiggy.%I',t);
    if t in ('restaurants','dishes') then
      execute format('create policy own on twiggy.%I for select using (true)',t);
    elsif t in ('order_items','order_status_history') then
      execute format('create policy own on twiggy.%I for select using (exists(select 1 from twiggy.orders o where o.id=order_id))',t);
    elsif t <> 'evaluation_sessions' then
      execute format('create policy own on twiggy.%I for select using (user_id::text=current_setting(''twiggy.uid'',true))',t);
    end if;
  end loop;
end $$;
