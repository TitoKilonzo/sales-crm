const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api/v1";
export type Session = { accessToken: string; refreshToken: string; user: { id: string; name: string; email: string; organizationId: string; role: string }; organization?: { id: string; name: string } };
export function getToken() { return localStorage.getItem("crm_access"); }
export function saveSession(s: Session) { localStorage.setItem("crm_access", s.accessToken); localStorage.setItem("crm_refresh", s.refreshToken); localStorage.setItem("crm_user", JSON.stringify(s.user)); if(s.organization) localStorage.setItem("crm_org", JSON.stringify(s.organization)); }
export function clearSession() { ["crm_access","crm_refresh","crm_user","crm_org"].forEach(k=>localStorage.removeItem(k)); }
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API}${path}`, { ...options, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}
export async function auth(path: string, data: unknown) {
  const response = await fetch(`${API}/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Authentication failed");
  saveSession(body);
  return body as Session;
}
