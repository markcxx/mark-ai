import {
  pgSchema,
  text,
  bigint,
  boolean,
  integer,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { users } from "../identity/schema";
import type { Announcement } from "../../shared/announcements";
import type { PublicSnapshot } from "../shares";

const work = pgSchema("markai_workbench");
const owner = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const millis = (name: string) => bigint(name, { mode: "number" }).notNull();

export const settings = work.table("settings", {
  name: text("name").primaryKey(),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(1),
});
export const documents = work.table(
  "documents",
  {
    user: owner(),
    id: text("id").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    revision: integer("revision").notNull(),
    updated: millis("updated"),
  },
  (t) => [primaryKey({ columns: [t.user, t.id] }), index("documents_recent").on(t.user, t.updated)],
);

export const shares = work.table(
  "shares",
  {
    id: text("id").primaryKey(),
    user: owner(),
    thread: text("thread").notNull(),
    created: millis("created"),
    data: jsonb("data").$type<PublicSnapshot>().notNull(),
  },
  (t) => [index("shares_thread").on(t.user, t.thread)],
);

export const usageLog = work.table(
  "usage_log",
  {
    id: text("id").primaryKey(),
    user: owner(),
    model: text("model").notNull(),
    kind: text("kind").notNull(),
    input: bigint("input", { mode: "number" }).notNull(),
    output: bigint("output", { mode: "number" }).notNull(),
    duration: millis("duration"),
    time: millis("time"),
  },
  (t) => [index("usage_recent").on(t.user, t.time), index("usage_all").on(t.time)],
);

export const events = work.table(
  "events",
  {
    id: text("id").primaryKey(),
    user: text("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    description: text("description").notNull(),
    time: millis("time"),
  },
  (t) => [index("events_recent").on(t.time)],
);

export const announcements = work.table("announcements", {
  id: text("id").primaryKey(),
  data: jsonb("data").$type<Announcement>().notNull(),
  published: boolean("published").notNull(),
  updated: millis("updated"),
});
