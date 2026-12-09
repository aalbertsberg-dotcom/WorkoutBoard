-- Isolated receipt/outbox fixture only; never run on production.
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
insert into auth.users values
 ('00000000-0000-4000-8000-000000000001','a@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000002','b@example.invalid',null),
 ('00000000-0000-4000-8000-000000000003','c@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000004','d@example.invalid',now());
