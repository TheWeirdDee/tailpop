import { sql } from "drizzle-orm";
import {
  bigserial, boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
const created = () => at("created_at").notNull().defaultNow();

export const workspace = pgTable("workspace", {
  id: text().primaryKey(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: created(),
});

export const run = pgTable(
  "run",
  {
    id: text().primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspace.id),
    /** full: a script. try: one visitor sentence. */
    kind: text({ enum: ["full", "try"] }).notNull(),
    title: text().notNull(),
    rights: jsonb().notNull(),
    settings: jsonb().notNull(),
    state: text({ enum: ["running", "finished", "stopped", "failed"] }).notNull().default("running"),
    capUsd: doublePrecision("cap_usd").notNull(),
    spentUsd: doublePrecision("spent_usd").notNull().default(0),
    visitor: text(),
    createdAt: created(),
    finishedAt: at("finished_at"),
  },
  (t) => [index("run_by_workspace").on(t.workspaceId, t.createdAt), index("run_by_visitor").on(t.visitor, t.createdAt)],
);

export const runLanguage = pgTable(
  "run_language",
  {
    runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
    language: text().notNull(),
    state: text({ enum: ["running", "finished", "stopped"] }).notNull().default("running"),
    wavUrl: text("wav_url"),
    mp3Url: text("mp3_url"),
    track: jsonb(),
    ratesBefore: jsonb("rates_before"),
    ratesAfter: jsonb("rates_after"),
    finishedAt: at("finished_at"),
  },
  (t) => [primaryKey({ columns: [t.runId, t.language] })],
);

export const line = pgTable(
  "line",
  {
    runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
    n: integer().notNull(),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    speaker: text().notNull(),
    approved: text().notNull(),
    approvedHash: text("approved_hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.n] })],
);

/** A line in one language, with its state. */
export const unit = pgTable(
  "unit",
  {
    id: text().primaryKey(),
    runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
    language: text().notNull(),
    n: integer().notNull(),
    supplied: text(),
    state: text().notNull().default("queued"),
    reason: text(),
    disagreed: boolean().notNull().default(false),
    keptTakeId: text("kept_take_id"),
    approvedBy: text("approved_by"),
    settledAt: at("settled_at"),
  },
  (t) => [uniqueIndex("unit_place").on(t.runId, t.language, t.n)],
);

export const lineEvent = pgTable(
  "line_event",
  {
    seq: bigserial({ mode: "number" }).primaryKey(),
    runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
    unitId: text("unit_id").notNull().references(() => unit.id, { onDelete: "cascade" }),
    state: text().notNull(),
    cause: text().notNull(),
    createdAt: created(),
  },
  (t) => [index("line_event_by_run").on(t.runId, t.seq)],
);

/** Typed records are stored whole in `data` and parsed with their schema on every read. */
const record = (name: string) =>
  pgTable(
    name,
    {
      id: text().primaryKey(),
      seq: bigserial({ mode: "number" }).notNull(),
      runId: text("run_id").references(() => run.id, { onDelete: "cascade" }),
      unitId: text("unit_id").references(() => unit.id, { onDelete: "cascade" }),
      data: jsonb().notNull(),
      createdAt: created(),
    },
    (t) => [index(`${name}_by_run`).on(t.runId, t.seq), index(`${name}_by_unit`).on(t.unitId, t.seq)],
  );

export const draft = record("draft");
export const hearing = record("hearing");
export const verdict = record("verdict");
export const retakePlan = record("retake_plan");
export const routeDecision = record("route_decision");
export const toolCall = record("tool_call");
export const guardrailEvent = record("guardrail_event");
export const review = record("review");

export const take = pgTable(
  "take",
  {
    id: text().primaryKey(),
    seq: bigserial({ mode: "number" }).notNull(),
    runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
    unitId: text("unit_id").notNull().references(() => unit.id, { onDelete: "cascade" }),
    /** Same text, voice, model and language give the same key. */
    requestKey: text("request_key").notNull(),
    peaks: jsonb(),
    data: jsonb().notNull(),
    createdAt: created(),
  },
  (t) => [index("take_by_unit").on(t.unitId, t.seq), index("take_by_request").on(t.requestKey), index("take_by_run").on(t.runId)],
);

export const dictionaryEntry = pgTable(
  "dictionary_entry",
  {
    id: text().primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
    language: text().notNull(),
    term: text().notNull(),
    data: jsonb().notNull(),
    uses: integer().notNull().default(0),
    createdAt: created(),
    deletedAt: at("deleted_at"),
  },
  (t) => [
    uniqueIndex("dictionary_term").on(t.workspaceId, t.language, t.term).where(sql`${t.deletedAt} is null`),
  ],
);

export const dictionaryChange = pgTable("dictionary_change", {
  seq: bigserial({ mode: "number" }).primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  entryId: text("entry_id").notNull(),
  runId: text("run_id"),
  unitId: text("unit_id"),
  action: text({ enum: ["uploaded", "learned", "used", "edited", "deleted"] }).notNull(),
  data: jsonb().notNull(),
  createdAt: created(),
});

export const speakingRate = pgTable(
  "speaking_rate",
  {
    workspaceId: text("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
    language: text().notNull(),
    model: text().notNull(),
    seconds: doublePrecision().notNull(),
    characters: integer().notNull(),
    takes: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.language, t.model] })],
);

/** One row per day and lane. Reservations are added in a single conditional update. */
export const spend = pgTable(
  "spend",
  {
    day: text().notNull(),
    lane: text({ enum: ["run", "visitor"] }).notNull(),
    usd: doublePrecision().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.lane] })],
);

export const reviewLink = pgTable("review_link", {
  tokenHash: text("token_hash").primaryKey(),
  runId: text("run_id").notNull().references(() => run.id, { onDelete: "cascade" }),
  language: text().notNull(),
  expiresAt: at("expires_at").notNull(),
  createdAt: created(),
});
