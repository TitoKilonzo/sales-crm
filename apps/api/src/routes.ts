import { Router } from "express";
import { and, desc, eq, ilike, or, sql, count } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db/client.js";
import { accounts, activities, auditLogs, contacts, leads, memberships, opportunities, organizations, pipelineStages, pipelines, users } from "./db/schema.js";
import { asyncHandler, requireAuth, requireRole } from "./middleware.js";
import { hashPassword, signAccess, signRefresh, verifyPassword, verifyRefresh } from "./security.js";

export const router = Router();
const registerSchema = z.object({
  name: z.string().trim().min(2).max(140),
  email: z.string().trim().email().max(255).transform(v => v.toLowerCase()),
  password: z.string().min(10).max(128),
  organizationName: z.string().trim().min(2).max(160)
});
const loginSchema = z.object({ email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(1), organizationId: z.string().uuid().optional() });
const leadSchema = z.object({ firstName: z.string().min(1).max(100), lastName: z.string().min(1).max(100), company: z.string().max(160).optional(), email: z.string().email().optional().or(z.literal("")), phone: z.string().max(50).optional(), source: z.string().max(80).optional(), notes: z.string().max(5000).optional() });
const accountSchema = z.object({ name: z.string().min(2).max(180), industry: z.string().max(100).optional(), website: z.string().max(255).optional(), phone: z.string().max(50).optional() });
const contactSchema = z.object({ firstName: z.string().min(1).max(100), lastName: z.string().min(1).max(100), accountId: z.string().uuid().optional(), email: z.string().email().optional().or(z.literal("")), phone: z.string().max(50).optional(), title: z.string().max(100).optional() });
const opportunitySchema = z.object({ name: z.string().min(2).max(180), amount: z.coerce.number().min(0), currency: z.string().length(3).default("KES"), accountId: z.string().uuid().optional(), pipelineId: z.string().uuid(), stageId: z.string().uuid(), expectedCloseDate: z.string().datetime().optional() });
const activitySchema = z.object({ subject: z.string().min(2).max(180), type: z.enum(["task","call","meeting","email"]).default("task"), description: z.string().max(5000).optional(), dueAt: z.string().datetime().optional() });

function slugify(s: string) { return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150); }
async function audit(orgId: string, userId: string, action: string, entityType: string, entityId?: string) {
  await db.insert(auditLogs).values({ organizationId: orgId, userId, action, entityType, entityId });
}
async function createSession(userId: string, organizationId: string) {
  const [u] = await db.select({ id: users.id, email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  const [m] = await db.select({ role: memberships.role }).from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.organizationId, organizationId))).limit(1);
  if (!u || !m) throw new Error("Membership not found");
  const auth = { ...u, organizationId, role: m.role };
  const refreshJwt = signRefresh(auth);
  return { accessToken: signAccess(auth), refreshToken: refreshJwt, user: auth };
}
router.get("/health", (_req, res) => res.json({ status: "ok", service: "sales-crm-api" }));

router.post("/auth/register", asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing.length) return res.status(409).json({ error: "An account with this email already exists" });
  const base = slugify(input.organizationName) || "workspace";
  const slug = `${base}-${cryptoSuffix()}`;
  const passwordHash = await hashPassword(input.password);
  const result = await db.transaction(async tx => {
    const [org] = await tx.insert(organizations).values({ name: input.organizationName, slug }).returning();
    const [user] = await tx.insert(users).values({ name: input.name, email: input.email, passwordHash }).returning({ id: users.id, email: users.email, name: users.name });
    await tx.insert(memberships).values({ organizationId: org.id, userId: user.id, role: "owner" });
    const [pipeline] = await tx.insert(pipelines).values({ organizationId: org.id, name: "Sales Pipeline", isDefault: true }).returning();
    await tx.insert(pipelineStages).values([
      { pipelineId: pipeline.id, name: "New", probability: 10, position: 1 },
      { pipelineId: pipeline.id, name: "Qualified", probability: 25, position: 2 },
      { pipelineId: pipeline.id, name: "Proposal", probability: 50, position: 3 },
      { pipelineId: pipeline.id, name: "Negotiation", probability: 75, position: 4 },
      { pipelineId: pipeline.id, name: "Closed Won", probability: 100, position: 5 }
    ]);
    return { org, user };
  });
  const session = await createSession(result.user.id, result.org.id);
  res.status(201).json({ ...session, organization: { id: result.org.id, name: result.org.name, slug: result.org.slug } });
}));

function cryptoSuffix() { return Math.random().toString(36).slice(2, 8); }

router.post("/auth/login", asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  if (!user || !(await verifyPassword(input.password, user.passwordHash))) return res.status(401).json({ error: "Invalid email or password" });
  const memberRows = await db.select({ organizationId: memberships.organizationId, role: memberships.role, orgName: organizations.name }).from(memberships).innerJoin(organizations, eq(memberships.organizationId, organizations.id)).where(eq(memberships.userId, user.id));
  const member = input.organizationId ? memberRows.find(m => m.organizationId === input.organizationId) : memberRows[0];
  if (!member) return res.status(403).json({ error: "No access to the requested organization" });
  const session = await createSession(user.id, member.organizationId);
  res.json({ ...session, organization: { id: member.organizationId, name: member.orgName }, organizations: memberRows });
}));

router.post("/auth/refresh", asyncHandler(async (req, res) => {
  const token = z.string().min(20).parse(req.body.refreshToken);
  try {
    const payload = verifyRefresh(token);
    const [user] = await db.select().from(users).where(eq(users.id, payload.id)).limit(1);
    if (!user) return res.status(401).json({ error: "Invalid session" });
    const session = await createSession(user.id, payload.organizationId);
    res.json(session);
  } catch { res.status(401).json({ error: "Refresh token expired or invalid" }); }
}));
router.post("/auth/logout", (_req, res) => res.status(204).end());
router.get("/auth/me", requireAuth, asyncHandler(async (req, res) => {
  const [org] = await db.select({ id: organizations.id, name: organizations.name, baseCurrency: organizations.baseCurrency }).from(organizations).where(eq(organizations.id, req.auth!.organizationId)).limit(1);
  res.json({ user: req.auth, organization: org });
}));

router.use(requireAuth);

router.get("/dashboard", asyncHandler(async (req, res) => {
  const orgId = req.auth!.organizationId;
  const [leadCount] = await db.select({ value: count() }).from(leads).where(eq(leads.organizationId, orgId));
  const [accountCount] = await db.select({ value: count() }).from(accounts).where(eq(accounts.organizationId, orgId));
  const [contactCount] = await db.select({ value: count() }).from(contacts).where(eq(contacts.organizationId, orgId));
  const [openDeals] = await db.select({ value: count() }).from(opportunities).where(and(eq(opportunities.organizationId, orgId), eq(opportunities.status, "open")));
  const [pipelineValue] = await db.select({ value: sql<string>`coalesce(sum(${opportunities.amount}), 0)` }).from(opportunities).where(and(eq(opportunities.organizationId, orgId), eq(opportunities.status, "open")));
  const recentLeads = await db.select().from(leads).where(eq(leads.organizationId, orgId)).orderBy(desc(leads.createdAt)).limit(5);
  const recentDeals = await db.select().from(opportunities).where(eq(opportunities.organizationId, orgId)).orderBy(desc(opportunities.createdAt)).limit(5);
  res.json({ metrics: { leads: leadCount.value, accounts: accountCount.value, contacts: contactCount.value, openDeals: openDeals.value, pipelineValue }, recentLeads, recentDeals });
}));

async function listRows<T>(res: any, query: any, table: any, orgId: string, searchFields: any[]) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const q = typeof query.q === "string" ? query.q.trim() : "";
  const conditions: any[] = [eq(table.organizationId, orgId)];
  if (q) conditions.push(or(...searchFields.map(f => ilike(f, `%${q}%`))));
  const where = and(...conditions);
  const [total] = await db.select({ value: count() }).from(table).where(where);
  const data = await db.select().from(table).where(where).orderBy(desc(table.createdAt)).limit(limit).offset((page - 1) * limit);
  res.json({ data, meta: { page, limit, total: total.value, totalPages: Math.ceil(total.value / limit) } });
}

router.get("/leads", asyncHandler(async (req, res) => listRows(res, req.query, leads, req.auth!.organizationId, [leads.firstName, leads.lastName, leads.company, leads.email])));
router.post("/leads", asyncHandler(async (req, res) => {
  const input = leadSchema.parse(req.body);
  const [row] = await db.insert(leads).values({ ...input, email: input.email || null, ownerId: req.auth!.id, organizationId: req.auth!.organizationId }).returning();
  await audit(req.auth!.organizationId, req.auth!.id, "lead.created", "lead", row.id);
  res.status(201).json(row);
}));
router.patch("/leads/:id", asyncHandler(async (req, res) => {
  const input = leadSchema.partial().extend({ status: z.enum(["new","contacted","qualified","unqualified"]).optional() }).parse(req.body);
  const [row] = await db.update(leads).set({ ...input, updatedAt: new Date() }).where(and(eq(leads.id, req.params.id), eq(leads.organizationId, req.auth!.organizationId))).returning();
  if (!row) return res.status(404).json({ error: "Lead not found" });
  await audit(req.auth!.organizationId, req.auth!.id, "lead.updated", "lead", row.id);
  res.json(row);
}));
router.delete("/leads/:id", requireRole("owner","admin","manager"), asyncHandler(async (req, res) => {
  const [row] = await db.delete(leads).where(and(eq(leads.id, req.params.id), eq(leads.organizationId, req.auth!.organizationId))).returning({ id: leads.id });
  if (!row) return res.status(404).json({ error: "Lead not found" });
  await audit(req.auth!.organizationId, req.auth!.id, "lead.deleted", "lead", row.id);
  res.status(204).end();
}));
router.post("/leads/:id/convert", asyncHandler(async (req, res) => {
  const input = z.object({ accountName: z.string().min(2).max(180), createOpportunity: z.boolean().default(true), amount: z.coerce.number().min(0).default(0), currency: z.string().length(3).default("KES") }).parse(req.body);
  const orgId = req.auth!.organizationId;
  const result = await db.transaction(async tx => {
    const [lead] = await tx.select().from(leads).where(and(eq(leads.id, req.params.id), eq(leads.organizationId, orgId))).limit(1);
    if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
    const [account] = await tx.insert(accounts).values({ organizationId: orgId, ownerId: req.auth!.id, name: input.accountName }).returning();
    const [contact] = await tx.insert(contacts).values({ organizationId: orgId, accountId: account.id, ownerId: req.auth!.id, firstName: lead.firstName, lastName: lead.lastName, email: lead.email, phone: lead.phone }).returning();
    let opportunity = null;
    if (input.createOpportunity) {
      const [pipe] = await tx.select().from(pipelines).where(eq(pipelines.organizationId, orgId)).limit(1);
      const [stage] = await tx.select().from(pipelineStages).where(eq(pipelineStages.pipelineId, pipe.id)).orderBy(pipelineStages.position).limit(1);
      [opportunity] = await tx.insert(opportunities).values({ organizationId: orgId, ownerId: req.auth!.id, accountId: account.id, contactId: contact.id, leadId: lead.id, pipelineId: pipe.id, stageId: stage.id, name: `${lead.firstName} ${lead.lastName} opportunity`, amount: String(input.amount), currency: input.currency }).returning();
    }
    await tx.update(leads).set({ status: "qualified", updatedAt: new Date() }).where(eq(leads.id, lead.id));
    return { account, contact, opportunity };
  });
  await audit(orgId, req.auth!.id, "lead.converted", "lead", req.params.id);
  res.status(201).json(result);
}));

router.get("/accounts", asyncHandler(async (req, res) => listRows(res, req.query, accounts, req.auth!.organizationId, [accounts.name, accounts.industry, accounts.website])));
router.post("/accounts", asyncHandler(async (req, res) => {
  const input = accountSchema.parse(req.body);
  const [row] = await db.insert(accounts).values({ ...input, ownerId: req.auth!.id, organizationId: req.auth!.organizationId }).returning();
  await audit(req.auth!.organizationId, req.auth!.id, "account.created", "account", row.id);
  res.status(201).json(row);
}));
router.get("/contacts", asyncHandler(async (req, res) => listRows(res, req.query, contacts, req.auth!.organizationId, [contacts.firstName, contacts.lastName, contacts.email])));
router.post("/contacts", asyncHandler(async (req, res) => {
  const input = contactSchema.parse(req.body);
  if (input.accountId) {
    const [account] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, input.accountId), eq(accounts.organizationId, req.auth!.organizationId))).limit(1);
    if (!account) return res.status(400).json({ error: "Account does not belong to this workspace" });
  }
  const [row] = await db.insert(contacts).values({ ...input, email: input.email || null, ownerId: req.auth!.id, organizationId: req.auth!.organizationId }).returning();
  await audit(req.auth!.organizationId, req.auth!.id, "contact.created", "contact", row.id);
  res.status(201).json(row);
}));
router.get("/opportunities", asyncHandler(async (req, res) => listRows(res, req.query, opportunities, req.auth!.organizationId, [opportunities.name, opportunities.currency])));
router.post("/opportunities", asyncHandler(async (req, res) => {
  const input = opportunitySchema.parse(req.body);
  const [pipe] = await db.select({ id: pipelines.id }).from(pipelines).where(and(eq(pipelines.id, input.pipelineId), eq(pipelines.organizationId, req.auth!.organizationId))).limit(1);
  const [stage] = await db.select({ id: pipelineStages.id }).from(pipelineStages).where(and(eq(pipelineStages.id, input.stageId), eq(pipelineStages.pipelineId, input.pipelineId))).limit(1);
  if (!pipe || !stage) return res.status(400).json({ error: "Invalid pipeline or stage" });
  const [row] = await db.insert(opportunities).values({ ...input, amount: String(input.amount), expectedCloseDate: input.expectedCloseDate ? new Date(input.expectedCloseDate) : null, ownerId: req.auth!.id, organizationId: req.auth!.organizationId }).returning();
  await audit(req.auth!.organizationId, req.auth!.id, "opportunity.created", "opportunity", row.id);
  res.status(201).json(row);
}));
router.patch("/opportunities/:id", asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().min(2).max(180).optional(), amount: z.coerce.number().min(0).optional(), stageId: z.string().uuid().optional(), status: z.enum(["open","won","lost"]).optional() }).parse(req.body);
  if (input.stageId) {
    const [stage] = await db.select({ id: pipelineStages.id }).from(pipelineStages).innerJoin(pipelines, eq(pipelineStages.pipelineId, pipelines.id)).where(and(eq(pipelineStages.id, input.stageId), eq(pipelines.organizationId, req.auth!.organizationId))).limit(1);
    if (!stage) return res.status(400).json({ error: "Invalid stage" });
  }
  const [row] = await db.update(opportunities).set({ ...input, amount: input.amount === undefined ? undefined : String(input.amount), updatedAt: new Date() }).where(and(eq(opportunities.id, req.params.id), eq(opportunities.organizationId, req.auth!.organizationId))).returning();
  if (!row) return res.status(404).json({ error: "Opportunity not found" });
  await audit(req.auth!.organizationId, req.auth!.id, "opportunity.updated", "opportunity", row.id);
  res.json(row);
}));
router.get("/activities", asyncHandler(async (req, res) => listRows(res, req.query, activities, req.auth!.organizationId, [activities.subject, activities.type])));
router.post("/activities", asyncHandler(async (req, res) => {
  const input = activitySchema.parse(req.body);
  const [row] = await db.insert(activities).values({ ...input, dueAt: input.dueAt ? new Date(input.dueAt) : null, ownerId: req.auth!.id, organizationId: req.auth!.organizationId }).returning();
  await audit(req.auth!.organizationId, req.auth!.id, "activity.created", "activity", row.id);
  res.status(201).json(row);
}));
router.get("/pipelines", asyncHandler(async (req, res) => {
  const rows = await db.select().from(pipelines).where(eq(pipelines.organizationId, req.auth!.organizationId));
  const result = await Promise.all(rows.map(async p => ({ ...p, stages: await db.select().from(pipelineStages).where(eq(pipelineStages.pipelineId, p.id)).orderBy(pipelineStages.position) })));
  res.json(result);
}));
