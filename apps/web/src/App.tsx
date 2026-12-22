import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, CalendarDays, Check, ChevronDown, CircleHelp, Command, ContactRound, FileText, Filter, LayoutDashboard, LogOut, Menu, Plus, Search, Settings, Target, Users, X } from "lucide-react";
import { api, auth, clearSession, getToken } from "./api";

type User = { id:string; name:string; email:string; organizationId:string; role:string };
type Lead = { id:string; firstName:string; lastName:string; company?:string; email?:string; status:string; source:string; createdAt:string };
type Account = { id:string; name:string; industry?:string; website?:string };
type Contact = { id:string; firstName:string; lastName:string; email?:string; phone?:string };
type Deal = { id:string; name:string; amount:string; currency:string; status:string; createdAt:string };
type ActivityRow = { id:string; subject:string; type:string; status:string; dueAt?:string };
type PageData<T> = { data:T[]; meta:{page:number;limit:number;total:number;totalPages:number} };
type Dashboard = { metrics:{leads:number;accounts:number;contacts:number;openDeals:number;pipelineValue:string};recentLeads:Lead[];recentDeals:Deal[] };
const money = (v:string|number, currency="KES") => new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:0}).format(Number(v||0));
const initials = (name:string) => name.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase();

export default function App() {
  const [user,setUser] = useState<User|null>(()=>{try{return JSON.parse(localStorage.getItem("crm_user")||"null")}catch{return null}});
  const [org,setOrg] = useState<any>(()=>{try{return JSON.parse(localStorage.getItem("crm_org")||"null")}catch{return null}});
  const [page,setPage] = useState("Dashboard");
  const [dashboard,setDashboard] = useState<Dashboard|null>(null);
  const [rows,setRows] = useState<any[]>([]);
  const [search,setSearch] = useState("");
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [modal,setModal] = useState(false);
  const [mobileNav,setMobileNav] = useState(false);
  const [authMode,setAuthMode] = useState<"login"|"register">("register");
  const [authBusy,setAuthBusy] = useState(false);
  const [form,setForm] = useState<Record<string,string>>({});
  const [notice,setNotice] = useState("");
  const nav = [
    {label:"WORKSPACE",items:[["Dashboard",LayoutDashboard],["Leads",Users],["Accounts",Building2],["Contacts",ContactRound],["Opportunities",Target],["Activities",CalendarDays]]},
    {label:"MANAGE",items:[["Sales Pipeline",Target],["AI Assistant",Command],["Reports",FileText],["Settings",Settings]]}
  ] as const;
  const load = async () => {
    if (!getToken()) return;
    setLoading(true); setError("");
    try {
      if(page==="Dashboard") setDashboard(await api<Dashboard>("/dashboard"));
      else if(page==="Sales Pipeline") {
        const [deals,pipes] = await Promise.all([api<PageData<Deal>>("/opportunities"),api<any[]>("/pipelines")]);
        setRows(deals.data.map(d=>({...d,stageName:pipes.flatMap(p=>p.stages.map((s:any)=>({...s,pipelineId:p.id}))).find((s:any)=>s.id=== (d as any).stageId)?.name||"Pipeline"})));
      } else if(["Leads","Accounts","Contacts","Opportunities","Activities"].includes(page)) {
        const endpoint = page.toLowerCase();
        const result = await api<PageData<any>>(`/${endpoint}?q=${encodeURIComponent(search)}&limit=50`);
        setRows(result.data);
      } else setRows([]);
    } catch(e:any) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(()=>{ if(user) load(); },[user,page]);
  useEffect(()=>{ if(user && page!=="Dashboard") { const t=setTimeout(load,250); return ()=>clearTimeout(t); } },[search]);
  const logout=()=>{clearSession();setUser(null);setOrg(null);setDashboard(null)};
  const submitAuth=async(e:React.FormEvent)=>{
    e.preventDefault();setAuthBusy(true);setError("");
    try { const s=await auth(authMode,authMode==="register"?{name:form.name,email:form.email,password:form.password,organizationName:form.organizationName}:{email:form.email,password:form.password});setUser(s.user);setOrg(s.organization||null);setPage("Dashboard"); }
    catch(e:any){setError(e.message)} finally{setAuthBusy(false)}
  };
  const createRecord=async(e:React.FormEvent)=>{
    e.preventDefault();setError("");
    try {
      const body:any={...form};
      if(page==="Leads") await api("/leads",{method:"POST",body:JSON.stringify(body)});
      if(page==="Accounts") await api("/accounts",{method:"POST",body:JSON.stringify(body)});
      if(page==="Contacts") await api("/contacts",{method:"POST",body:JSON.stringify(body)});
      if(page==="Activities") await api("/activities",{method:"POST",body:JSON.stringify(body)});
      if(page==="Opportunities") {
        const pipes=await api<any[]>("/pipelines"); const p=pipes[0]; body.pipelineId=p.id;body.stageId=p.stages[0].id;body.amount=Number(body.amount||0);body.currency=body.currency||"KES";
        await api("/opportunities",{method:"POST",body:JSON.stringify(body)});
      }
      setModal(false);setForm({});setNotice(`${page.slice(0,-1)} created successfully`);await load();
    } catch(e:any){setError(e.message)}
  };
  const title = page==="Sales Pipeline"?"Sales Pipeline":page;
  if(!user) return <div className="auth-shell"><div className="auth-brand"><div className="brand-mark">S</div><span>Sales<span className="blue">CRM</span></span></div><div className="auth-card"><div className="eyebrow">YOUR SALES WORKSPACE</div><h1>{authMode==="register"?"Build better customer relationships.":"Welcome back."}</h1><p className="muted">{authMode==="register"?"Create your company workspace and start managing your sales.":"Sign in to continue to your sales workspace."}</p><form onSubmit={submitAuth} className="form-stack">{authMode==="register"&&<><label>Your name<input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Jane Smith"/></label><label>Organization name<input required value={form.organizationName||""} onChange={e=>setForm({...form,organizationName:e.target.value})} placeholder="Acme Limited"/></label></>}<label>Work email<input type="email" required value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})} placeholder="you@company.com"/></label><label>Password<input type="password" minLength={authMode==="register"?10:1} required value={form.password||""} onChange={e=>setForm({...form,password:e.target.value})} placeholder="Enter your password"/></label>{error&&<div className="alert">{error}</div>}<button className="primary full" disabled={authBusy}>{authBusy?"Please wait…":authMode==="register"?"Create workspace":"Sign in"}</button></form><p className="switch-auth">{authMode==="register"?"Already have an account?":"New to Sales CRM?"} <button className="link" onClick={()=>{setAuthMode(authMode==="register"?"login":"register");setError("")}}>{authMode==="register"?"Sign in":"Create an account"}</button></p></div><p className="auth-foot">Secure workspace access · Sales CRM</p></div>;
  const listConfig:any = {
    Leads:{cols:["Lead","Company","Email","Source","Status"],keys:["name","company","email","source","status"]},
    Accounts:{cols:["Account","Industry","Website"],keys:["name","industry","website"]},
    Contacts:{cols:["Contact","Email","Phone"],keys:["name","email","phone"]},
    Opportunities:{cols:["Opportunity","Amount","Currency","Status"],keys:["name","amount","currency","status"]},
    Activities:{cols:["Activity","Type","Due date","Status"],keys:["subject","type","dueAt","status"]}
  };
  const formatRow=(r:any,k:string)=>{
    if(k==="name"&&r.firstName)return `${r.firstName} ${r.lastName}`;
    if(k==="name")return r.name;
    if(k==="amount")return money(r.amount,r.currency);
    if(k==="dueAt")return r.dueAt?new Date(r.dueAt).toLocaleDateString():"—";
    return r[k]||"—";
  };
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?"show":""}`}><div className="side-brand"><div className="brand-mark">S</div><span>Sales<span className="blue">CRM</span></span><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div><div className="workspace-switch"><div className="org-icon">{(org?.name||"W")[0]}</div><div className="org-copy"><strong>{org?.name||"My Workspace"}</strong><small>Business workspace</small></div><ChevronDown size={15}/></div>{nav.map(group=><div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(([label,Icon]:any)=><button key={label} onClick={()=>{setPage(label);setMobileNav(false)}} className={`nav-item ${page===label?"active":""}`}><Icon size={18}/><span>{label}</span>{label==="AI Assistant"&&<span className="new-tag">AI</span>}</button>)}</div>)}<div className="sidebar-bottom"><div className="help-card"><CircleHelp size={18}/><div><strong>Need help?</strong><small>Explore CRM resources</small></div></div><button className="nav-item" onClick={logout}><LogOut size={18}/>Sign out</button><div className="profile"><div className="avatar">{initials(user.name)}</div><div className="profile-copy"><strong>{user.name}</strong><small>{user.role}</small></div><button className="icon-btn" onClick={logout}><LogOut size={16}/></button></div></div></aside>
    {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main"><header className="topbar"><button className="icon-btn menu-btn" onClick={()=>setMobileNav(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> <strong>{title}</strong></div><div className="top-actions"><div className="top-search"><Search size={16}/><input placeholder="Search this page…" value={search} onChange={e=>setSearch(e.target.value)}/><kbd>⌘ K</kbd></div><button className="icon-btn notification"><Bell size={19}/><i/></button><div className="avatar small">{initials(user.name)}</div></div></header>
    <div className="content"><div className="page-heading"><div><div className="eyebrow">OVERVIEW</div><h1>{title}</h1><p>{page==="Dashboard"?"A clear view of your sales performance and customer relationships.":`Manage your ${page.toLowerCase()} in one place.`}</p></div>{["Leads","Accounts","Contacts","Opportunities","Activities"].includes(page)&&<button className="primary" onClick={()=>{setForm({});setModal(true)}}><Plus size={17}/> Add {page==="Opportunities"?"Opportunity":page.slice(0,-1)}</button>}</div>
    {error&&<div className="alert page-alert">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}{notice&&<div className="success-note"><Check size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
    {page==="Dashboard"&&dashboard&&<><div className="metric-grid"><Metric title="Total leads" value={dashboard.metrics.leads} icon={<Users/>} tint="blue" foot="Across your workspace"/><Metric title="Accounts" value={dashboard.metrics.accounts} icon={<Building2/>} tint="violet" foot="Customer organizations"/><Metric title="Contacts" value={dashboard.metrics.contacts} icon={<ContactRound/>} tint="amber" foot="People in your CRM"/><Metric title="Open opportunities" value={dashboard.metrics.openDeals} icon={<Target/>} tint="green" foot="Active sales deals"/></div><div className="dash-grid"><section className="panel"><div className="panel-head"><div><h2>Pipeline overview</h2><p>Current value of open opportunities</p></div><span className="period-pill">All time</span></div><div className="pipeline-value">{money(dashboard.metrics.pipelineValue,"KES")}</div><div className="pipeline-caption"><span className="dot green-dot"/> Total open pipeline value</div><div className="pipeline-bars"><div style={{width:"100%"}}/><div style={{width:"72%"}}/><div style={{width:"46%"}}/><div style={{width:"28%"}}/></div><div className="bar-legend"><span>Pipeline value</span><strong>Live data</strong></div></section><section className="panel"><div className="panel-head"><div><h2>Quick actions</h2><p>Move your sales forward</p></div></div><div className="quick-actions"><button onClick={()=>{setPage("Leads");setForm({});setModal(true)}}><span className="qa-icon blue-bg"><Users size={18}/></span><span><strong>Add a lead</strong><small>Capture a new prospect</small></span><Plus size={16}/></button><button onClick={()=>{setPage("Opportunities");setForm({});setModal(true)}}><span className="qa-icon green-bg"><Target size={18}/></span><span><strong>Create opportunity</strong><small>Track a potential deal</small></span><Plus size={16}/></button><button onClick={()=>{setPage("Activities");setForm({});setModal(true)}}><span className="qa-icon amber-bg"><CalendarDays size={18}/></span><span><strong>Schedule activity</strong><small>Plan your next follow-up</small></span><Plus size={16}/></button></div></section></div><section className="panel table-panel"><div className="panel-head"><div><h2>Recent leads</h2><p>Your latest captured prospects</p></div><button className="text-button" onClick={()=>setPage("Leads")}>View all <ArrowUpRight size={15}/></button></div><DataTable headers={["Lead","Company","Source","Status","Added"]} rows={dashboard.recentLeads.map(l=>[<strong>{l.firstName} {l.lastName}</strong>,l.company||"—",l.source,<Status value={l.status}/>,new Date(l.createdAt).toLocaleDateString()])}/></section></>}
    {page==="Sales Pipeline"&&<div className="pipeline-board">{rows.length===0&&!loading?<div className="empty">No opportunities yet. Create one to populate your pipeline.</div>:rows.map((r:any)=><div className="deal-card" key={r.id}><span className="status-chip">{r.stageName}</span><h3>{r.name}</h3><strong>{money(r.amount,r.currency)}</strong><small>{r.currency} · {r.status}</small></div>)}</div>}
    {listConfig[page]&&<section className="panel table-panel"><div className="panel-head"><div><h2>All {page.toLowerCase()}</h2><p>{rows.length} records on this page</p></div><button className="filter-btn" onClick={()=>setSearch("")}><Filter size={15}/> Clear search</button></div>{loading?<div className="empty">Loading records…</div>:rows.length===0?<div className="empty"><div className="empty-icon"><Search/></div><strong>No {page.toLowerCase()} found</strong><span>Add your first record to get started.</span></div>:<DataTable headers={listConfig[page].cols} rows={rows.map(r=>listConfig[page].keys.map((k:string)=>k==="status"?<Status value={r.status}/>:formatRow(r,k)))}/>}</section>}
    {page==="AI Assistant"&&<section className="panel ai-panel"><div className="ai-orb"><Command size={28}/></div><h2>Your AI sales copilot</h2><p>AI integration is an extension point in this foundation release. Connect a provider and configure tenant-scoped context retrieval before enabling live AI responses.</p><div className="ai-features"><span>Lead insights</span><span>Email drafting</span><span>Deal risk analysis</span><span>Customer summaries</span></div><div className="alert">AI actions are intentionally not simulated. No customer data is sent to an AI provider in this release.</div></section>}
    {["Reports","Settings"].includes(page)&&<section className="panel empty"><div className="empty-icon"><FileText/></div><strong>{page} module foundation</strong><span>This module is scheduled for the next implementation milestone.</span></section>}
    </div></main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><form className="modal" onSubmit={createRecord}><div className="modal-head"><div><div className="eyebrow">NEW RECORD</div><h2>Add {page==="Opportunities"?"Opportunity":page.slice(0,-1)}</h2></div><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><div className="form-stack">
      {page==="Leads"&&<><label>First name<input required value={form.firstName||""} onChange={e=>setForm({...form,firstName:e.target.value})}/></label><label>Last name<input required value={form.lastName||""} onChange={e=>setForm({...form,lastName:e.target.value})}/></label><label>Company<input value={form.company||""} onChange={e=>setForm({...form,company:e.target.value})}/></label><label>Email<input type="email" value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Phone<input value={form.phone||""} onChange={e=>setForm({...form,phone:e.target.value})}/></label><label>Source<select value={form.source||"manual"} onChange={e=>setForm({...form,source:e.target.value})}><option value="manual">Manual</option><option value="website">Website</option><option value="referral">Referral</option><option value="campaign">Campaign</option></select></label></>}
      {page==="Accounts"&&<><label>Account name<input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Industry<input value={form.industry||""} onChange={e=>setForm({...form,industry:e.target.value})}/></label><label>Website<input value={form.website||""} onChange={e=>setForm({...form,website:e.target.value})}/></label><label>Phone<input value={form.phone||""} onChange={e=>setForm({...form,phone:e.target.value})}/></label></>}
      {page==="Contacts"&&<><label>First name<input required value={form.firstName||""} onChange={e=>setForm({...form,firstName:e.target.value})}/></label><label>Last name<input required value={form.lastName||""} onChange={e=>setForm({...form,lastName:e.target.value})}/></label><label>Email<input type="email" value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Phone<input value={form.phone||""} onChange={e=>setForm({...form,phone:e.target.value})}/></label></>}
      {page==="Opportunities"&&<><label>Opportunity name<input required value={form.name||""} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Amount<input type="number" min="0" step="0.01" value={form.amount||""} onChange={e=>setForm({...form,amount:e.target.value})}/></label><label>Currency<select value={form.currency||"KES"} onChange={e=>setForm({...form,currency:e.target.value})}>{["KES","USD","EUR","GBP","TZS","UGX","ZAR"].map(c=><option key={c}>{c}</option>)}</select></label></>}
      {page==="Activities"&&<><label>Subject<input required value={form.subject||""} onChange={e=>setForm({...form,subject:e.target.value})}/></label><label>Type<select value={form.type||"task"} onChange={e=>setForm({...form,type:e.target.value})}>{["task","call","meeting","email"].map(c=><option key={c}>{c}</option>)}</select></label><label>Due date<input type="datetime-local" value={form.dueAt||""} onChange={e=>setForm({...form,dueAt:e.target.value?new Date(e.target.value).toISOString(): ""})}/></label><label>Description<textarea value={form.description||""} onChange={e=>setForm({...form,description:e.target.value})}/></label></>}
    </div>{error&&<div className="alert">{error}</div>}<div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Cancel</button><button className="primary"><Plus size={16}/> Create record</button></div></form></div>}
  </div>;
}
function Metric({title,value,icon,tint,foot}:any){return <div className="metric-card"><div className={`metric-icon ${tint}`}>{icon}</div><div className="metric-title">{title}</div><div className="metric-value">{value.toLocaleString()}</div><div className="metric-foot">{foot}</div></div>}
function Status({value}:any){const v=String(value||"new").toLowerCase();return <span className={`status ${v}`}>{v.replace("_"," ")}</span>}
function DataTable({headers,rows}:any){return <div className="table-wrap"><table><thead><tr>{headers.map((h:string)=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r:any[],i:number)=><tr key={i}>{r.map((c:any,j:number)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}
