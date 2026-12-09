-- Disposable fixture only. No actual Auth sessions are created.
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users on delete cascade,not_after timestamptz);
