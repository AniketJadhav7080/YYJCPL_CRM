export interface User {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  client_id: string | null;
  branch_id: string | null;
}

export const API_BASE = import.meta.env.VITE_API_URL || "";

const TOKEN_KEY = "yyjcpl_token";
const USER_KEY = "yyjcpl_user";

const DEPARTMENT_SCOPED_TABLES = new Set([
  "clients", "client_contacts", "client_agreements", "client_followups", "client_documents",
  "candidates", "requirements", "pipeline", "interviews", "placements", "invoices",
  "franchises", "franchise_leads", "franchise_trainings", "leads", "lead_followups",
  "quotations", "deals", "sales_payments", "transactions", "receipts", "documents",
]);

let activeDepartment: string | null = null;

export function setActiveDepartment(dept: string | null) {
  activeDepartment = dept;
}

export function getActiveDepartment(): string | null {
  return activeDepartment;
}

function deptScoped(table: string): boolean {
  return activeDepartment != null && DEPARTMENT_SCOPED_TABLES.has(table);
}

const listeners = new Set<(event: string, user: User | null) => void>();

function emit(event: string, user: User | null) {
  listeners.forEach((cb) => cb(event, user));
}

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function getStoredUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

function setSession(token: string | null, user: User | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> || {}) };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    return { data: null, error: { message: "Cannot reach the server. Please try again." } };
  }

  let body: any = null;
  try { body = await res.json(); } catch { /* non-JSON response body */ }

  if (!res.ok) {
    const msg = body?.error || body?.message || `Request failed (${res.status})`;
    return { data: null, error: { message: msg } };
  }
  return { data: body, error: null };
}

const JOIN_RE = /([a-zA-Z_]+):([a-zA-Z_]+)\(([^)]*)\)/g;

function parseSelect(select: string): { columns: string; joins: { alias: string; table: string; cols: string }[] } {
  const joins: { alias: string; table: string; cols: string }[] = [];
  let columns = select.replace(JOIN_RE, (_m, alias, table, cols) => {
    joins.push({ alias, table, cols });
    return "";
  });
  columns = columns.replace(/\s*,\s*$/g, "").replace(/^,\s*/, "").trim();
  return { columns: columns || "*", joins };
}

class QueryBuilder {
  private table: string;
  private selectCols = "*";
  private joins: { alias: string; table: string; cols: string }[] = [];
  private filters: string[] = [];
  private orderCol = "";
  private orderDir = "desc";
  private limitVal: number | null = null;
  private offsetVal = 0;
  private countExact = false;
  private headOnly = false;
  private singleVal = false;
  private method: "select" | "insert" | "update" | "delete" = "select";
  private payload: any = null;
  private updateId: string | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(cols: string, opts?: { count?: string; head?: boolean }) {
    const parsed = parseSelect(cols);
    this.selectCols = parsed.columns;
    this.joins = parsed.joins;
    if (opts?.count === "exact") this.countExact = true;
    if (opts?.head) this.headOnly = true;
    if (this.method !== "insert") this.method = "select";
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push(`${encodeURIComponent(col)}=${encodeURIComponent(String(val))}`);
    return this;
  }

  in(col: string, vals: any[]) {
    this.filters.push(`${encodeURIComponent(col)}=${vals.map((v) => encodeURIComponent(String(v))).join(",")}`);
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push(`${encodeURIComponent(col)}__gte=${encodeURIComponent(String(val))}`);
    return this;
  }

  lte(col: string, val: any) {
    this.filters.push(`${encodeURIComponent(col)}__lte=${encodeURIComponent(String(val))}`);
    return this;
  }

  match(filter: Record<string, any>) {
    for (const [k, v] of Object.entries(filter)) {
      if (Array.isArray(v)) this.in(k, v);
      else this.eq(k, v);
    }
    return this;
  }

  or(conditions: string) {
    const parts = String(conditions).split(",");
    const fields: string[] = [];
    const terms: string[] = [];
    parts.forEach((p) => {
      const m = p.match(/^([a-zA-Z_]+)(::[a-zA-Z_]+)?\.ilike\.(.*)$/);
      if (m) {
        fields.push(m[1]);
        terms.push(m[3].replace(/^%/, "").replace(/%$/, ""));
      }
    });
    if (fields.length && terms.length) {
      const term = terms[0];
      this.filters.push(`search=${encodeURIComponent(term)}&search_fields=${fields.map(encodeURIComponent).join(",")}`);
    }
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col;
    this.orderDir = opts?.ascending === false ? "desc" : "asc";
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  offset(n: number) {
    this.offsetVal = n;
    return this;
  }

  single() {
    this.singleVal = true;
    return this;
  }

  insert(rows: any[]) {
    this.method = "insert";
    this.payload = rows?.[0] ?? rows;
    return this;
  }

  update(row: any) {
    this.method = "update";
    this.payload = row;
    return this;
  }

  delete() {
    this.method = "delete";
    return this;
  }

  async execute(): Promise<{ data: any; error: any; count?: number }> {
    try {
      if (this.method === "select") {
        const params = [...this.filters];
        if (deptScoped(this.table)) params.push(`department=${encodeURIComponent(activeDepartment!)}`);
        if (this.table === "dashboard_stats") params.push(`department=${encodeURIComponent(activeDepartment || "")}`);
        if (this.orderCol) {
          params.push(`order=${encodeURIComponent(this.orderCol)}&dir=${this.orderDir}`);
        }
        if (this.limitVal !== null) params.push(`limit=${this.limitVal}`);
        if (this.offsetVal) params.push(`offset=${this.offsetVal}`);
        params.push(`select=${encodeURIComponent(this.selectCols)}`);

        const { data, error } = await request(`/api/${this.table}?${params.join("&")}`);
        if (error) return { data: null, error };
        const rows = data?.data ?? [];
        const total = data?.total ?? rows.length;

        let result = rows;
        if (this.joins.length && result.length) {
          for (const join of this.joins) {
            const fk = `${join.alias}_id`;
            const ids = result.map((r: any) => r[fk]).filter(Boolean);
            const byId = new Map();
            if (ids.length) {
              const deptParam = activeDepartment && DEPARTMENT_SCOPED_TABLES.has(join.table) ? `&department=${encodeURIComponent(activeDepartment)}` : "";
              const { data: jd, error: je } = await request(`/api/${join.table}?select=${encodeURIComponent(join.cols)}&id=${ids.map(encodeURIComponent).join(",")}${deptParam}`);
              if (!je && jd?.data) jd.data.forEach((r: any) => byId.set(r.id, r));
            }
            result = result.map((r: any) => ({ ...r, [join.alias]: r[fk] ? byId.get(r[fk]) ?? null : null }));
          }
        }

        const out: any = {
          data: this.singleVal ? (result[0] ?? null) : result,
          error: null,
        };
        if (this.countExact) out.count = total;
        return out;
      }

      if (this.method === "insert") {
        let payload = this.payload;
        if (deptScoped(this.table) && payload && !payload.department) {
          payload = { ...payload, department: activeDepartment };
        }
        return request(`/api/${this.table}`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      if (this.method === "update") {
        const idParam = this.filters.find((f) => f.startsWith("id="));
        if (!idParam) return { data: null, error: { message: "Missing id filter" } };
        const id = decodeURIComponent(idParam.split("=")[1]);
        const deptParam = deptScoped(this.table) && activeDepartment ? `?department=${encodeURIComponent(activeDepartment)}` : "";
        return request(`/api/${this.table}/${encodeURIComponent(id)}${deptParam}`, {
          method: "PATCH",
          body: JSON.stringify(this.payload),
        });
      }

      if (this.method === "delete") {
        const idParam = this.filters.find((f) => f.startsWith("id="));
        if (!idParam) return { data: null, error: { message: "Missing id filter" } };
        const id = decodeURIComponent(idParam.split("=")[1]);
        const deptParam = deptScoped(this.table) && activeDepartment ? `?department=${encodeURIComponent(activeDepartment)}` : "";
        return request(`/api/${this.table}/${encodeURIComponent(id)}${deptParam}`, { method: "DELETE" });
      }

      return { data: null, error: { message: "Unknown operation" } };
    } catch (err: any) {
      return { data: null, error: { message: err?.message || "Request failed" } };
    }
  }

  then(onFulfilled?: (value: any) => any, onRejected?: (reason: any) => any) {
    return this.execute().then(onFulfilled, onRejected);
  }

  catch(onRejected?: (reason: any) => any) {
    return this.execute().catch(onRejected);
  }
}

const auth = {
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const { data, error } = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (error) return { data: null, error };
    const user: User = data.user;
    setSession(data.token, user);
    emit("SIGNED_IN", user);
    return { data: { user, session: { user } }, error: null };
  },

  async signOut() {
    setSession(null, null);
    emit("SIGNED_OUT", null);
    return { error: null };
  },

  async getSession() {
    const token = getToken();
    const user = getStoredUser();
    if (!token) return { data: { session: null } };
    return { data: { session: user ? { user, access_token: token } : null } };
  },

  async getUser() {
    const user = getStoredUser();
    return { data: { user }, error: null };
  },

  onAuthStateChange(cb: (event: string, session: any) => void) {
    const wrapped = (event: string, user: User | null) => {
      cb(event, user ? { user } : null);
    };
    listeners.add(wrapped);
    return { data: { subscription: { unsubscribe: () => listeners.delete(wrapped) } } };
  },
};

const storage = {
  from(_bucket: string) {
    return {
      async upload(name: string, file: File | Blob) {
        const fd = new FormData();
        fd.append("name", name);
        fd.append("file", file, file instanceof File ? file.name : name);
        return request("/api/upload", { method: "POST", body: fd });
      },
      getPublicUrl(name: string) {
        return { data: { publicUrl: `${API_BASE}/api/upload/${encodeURIComponent(name)}` } };
      },
      async remove(names: string[]) {
        for (const name of names) {
          const { error } = await request(`/api/upload/${encodeURIComponent(name)}`, { method: "DELETE" });
          if (error) return { error };
        }
        return { error: null };
      },
    };
  },
};

export function fileUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http")) return url;
  const token = getToken();
  return token ? `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}` : url;
}

export const supabase = {
  from: (table: string) => new QueryBuilder(table),
  auth,
  storage,
};
