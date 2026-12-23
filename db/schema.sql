create extension if not exists pgcrypto;

create table if not exists profiles (
  user_id text primary key,
  email text not null unique,
  full_name text not null,
  role text not null default 'customer' check (role in ('customer','owner','admin')),
  approval_status text not null default 'approved' check (approval_status in ('pending','approved','suspended')),
  created_at timestamptz not null default now()
);

create table if not exists businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id text not null unique references profiles(user_id) on delete cascade,
  name text not null,
  description text not null default '',
  phone text not null default '',
  whatsapp_phone text not null default '',
  location text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_kes numeric(12,2) not null check (price_kes >= 0),
  image_url text not null default '',
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists products_business_id_idx on products(business_id);
create index if not exists products_available_idx on products(is_available);


-- One-time KES 100 M-Pesa fee for business-owner applications.
alter table businesses
  add column if not exists application_payment_status text not null default 'unpaid'
  check (application_payment_status in ('unpaid','pending','paid','failed'));
alter table businesses add column if not exists application_payment_checkout_id text;

create table if not exists business_application_payments (
  id uuid primary key default gen_random_uuid(),
  owner_user_id text not null references profiles(user_id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  amount_kes integer not null default 100 check (amount_kes = 100),
  phone_number text not null,
  account_reference text not null unique,
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt_number text,
  result_code integer,
  result_description text,
  status text not null default 'initiated' check (status in ('initiated','pending','paid','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists business_application_payments_owner_idx
  on business_application_payments(owner_user_id, created_at desc);
