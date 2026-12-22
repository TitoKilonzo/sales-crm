export type AuthUser = { id: string; email: string; name: string; organizationId: string; role: string };
declare global {
  namespace Express { interface Request { auth?: AuthUser } }
}
