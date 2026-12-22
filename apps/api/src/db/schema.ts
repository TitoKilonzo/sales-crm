import { pgTable, uuid, varchar, text, timestamp, boolean, numeric, integer, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  baseCurrency: varchar("base_currency", { length: 3 }).notNull().default("KES"),
  timezone: varchar("timezone", { length: 80 }).notNull().default("Africa/Nairobi"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: created()
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 140 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  createdAt: created()
}, t => [uniqueIndex("users_email_unique").on(t.email)]);

export const memberships = pgTable("memberships", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 30 }).notNull().default("sales_rep"),
  createdAt: created()
}, t => [uniqueIndex("membership_org_user_unique").on(t.organizationId, t.userId), index("membership_user_idx").on(t.userId)]);

export const leads = pgTable("leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  company: varchar("company", { length: 160 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  source: varchar("source", { length: 80 }).notNull().default("manual"),
  status: varchar("status", { length: 30 }).notNull().default("new"),
  notes: text("notes"),
  createdAt: created(),
  updatedAt: updated()
}, t => [index("leads_org_created_idx").on(t.organizationId, t.createdAt), index("leads_org_status_idx").on(t.organizationId, t.status), index("leads_owner_idx").on(t.ownerId)]);

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  name: varchar("name", { length: 180 }).notNull(),
  industry: varchar("industry", { length: 100 }),
  website: varchar("website", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  createdAt: created(),
  updatedAt: updated()
}, t => [index("accounts_org_name_idx").on(t.organizationId, t.name)]);

export const contacts = pgTable("contacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  title: varchar("title", { length: 100 }),
  createdAt: created(),
  updatedAt: updated()
}, t => [index("contacts_org_name_idx").on(t.organizationId, t.lastName)]);

export const pipelines = pgTable("pipelines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: created()
});

export const pipelineStages = pgTable("pipeline_stages", {
  id: uuid("id").defaultRandom().primaryKey(),
  pipelineId: uuid("pipeline_id").notNull().references(() => pipelines.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  probability: integer("probability").notNull().default(10),
  position: integer("position").notNull()
}, t => [index("pipeline_stages_pipeline_idx").on(t.pipelineId, t.position)]);

export const opportunities = pgTable("opportunities", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
  pipelineId: uuid("pipeline_id").notNull().references(() => pipelines.id),
  stageId: uuid("stage_id").notNull().references(() => pipelineStages.id),
  name: varchar("name", { length: 180 }).notNull(),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull().default("0"),
  currency: varchar("currency", { length: 3 }).notNull().default("KES"),
  expectedCloseDate: timestamp("expected_close_date", { withTimezone: true }),
  status: varchar("status", { length: 20 }).notNull().default("open"),
  createdAt: created(),
  updatedAt: updated()
}, t => [index("opps_org_stage_idx").on(t.organizationId, t.stageId), index("opps_org_close_idx").on(t.organizationId, t.expectedCloseDate)]);

export const activities = pgTable("activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  type: varchar("type", { length: 30 }).notNull().default("task"),
  subject: varchar("subject", { length: 180 }).notNull(),
  description: text("description"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  status: varchar("status", { length: 20 }).notNull().default("open"),
  createdAt: created()
}, t => [index("activities_org_due_idx").on(t.organizationId, t.dueAt)]);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 80 }).notNull(),
  entityId: uuid("entity_id"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
  createdAt: created()
}, t => [index("audit_org_created_idx").on(t.organizationId, t.createdAt)]);
