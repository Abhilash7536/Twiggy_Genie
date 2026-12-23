-- The backend alone mediates invite access. No client grants or RLS policies.
create table if not exists twiggy.group_orders (
    invite uuid primary key default gen_random_uuid(),
    host_id uuid not null unique references twiggy.profiles on delete cascade,
    revision uuid not null default gen_random_uuid(),
    expires_at timestamptz not null default (now() + interval '2 hours')
);
create table if not exists twiggy.group_picks (
    invite uuid references twiggy.group_orders on delete cascade,
    user_id uuid references twiggy.profiles on delete cascade,
    dish_id text references twiggy.dishes,
    quantity int not null check (quantity between 1 and 10),
    primary key (invite, user_id, dish_id)
);
alter table twiggy.group_orders enable row level security;
alter table twiggy.group_picks enable row level security;
