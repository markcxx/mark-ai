-- Workbench data uses the existing identity directory. Do not recreate the legacy public tables.
CREATE SCHEMA IF NOT EXISTS markai_workbench;
REVOKE ALL ON SCHEMA markai_workbench FROM PUBLIC;
CREATE TABLE IF NOT EXISTS markai_workbench.settings (
  name text PRIMARY KEY,
  payload text NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);
CREATE TABLE IF NOT EXISTS markai_workbench.documents (
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  data jsonb NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  updated bigint NOT NULL,
  PRIMARY KEY (user_id,id)
);
CREATE INDEX IF NOT EXISTS documents_recent ON markai_workbench.documents(user_id,updated);
CREATE TABLE IF NOT EXISTS markai_workbench.shares (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  thread text NOT NULL,
  created bigint NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS shares_thread ON markai_workbench.shares(user_id,thread);
CREATE TABLE IF NOT EXISTS markai_workbench.usage_log (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  model text NOT NULL,
  kind text NOT NULL,
  input bigint NOT NULL,
  output bigint NOT NULL,
  duration bigint NOT NULL,
  time bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_recent ON markai_workbench.usage_log(user_id,time);
CREATE INDEX IF NOT EXISTS usage_all ON markai_workbench.usage_log(time);
CREATE TABLE IF NOT EXISTS markai_workbench.events (
  id text PRIMARY KEY,
  user_id text REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  description text NOT NULL,
  time bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS events_recent ON markai_workbench.events(time);
CREATE TABLE IF NOT EXISTS markai_workbench.announcements (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  published boolean NOT NULL,
  updated bigint NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS announcements_featured ON markai_workbench.announcements ((data->>'channel'))
  WHERE published AND data->>'channel' <> 'inbox';
