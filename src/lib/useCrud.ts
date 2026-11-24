import { useState, useEffect, useCallback, useRef } from "react";
import { supabase, getActiveDepartment, readStoredSession } from "@/lib/supabase/client";

const cache = new Map<string, { data: any[]; ts: number }>();
const CACHE_TTL = 300_000;
const PAGE_SIZE = 1000;
const SEARCH_DEBOUNCE_MS = 300;

export function useCrud<T extends Record<string, any>>(
  table: string,
  searchFields: string[],
  orderBy = { column: "created_at", ascending: false as boolean }
) {
  const cacheKey = `${table}|${readStoredSession().user?.id ?? ""}|${getActiveDepartment() ?? ""}|${orderBy.column}|${orderBy.ascending ? "asc" : "desc"}`;
  const cached = cache.get(cacheKey);
  const hasCached = !!(cached && Date.now() - cached.ts < CACHE_TTL);
  const initData = (hasCached ? cached!.data : []) as T[];
  const [data, setData] = useState<T[]>(initData);
  const [loading, setLoading] = useState(!hasCached);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fieldsKey = searchFields.join(",");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current); };
  }, []);

  const fetch = useCallback(async (search?: string) => {
    setLoading(true);
    setError(null);
    try {
      const t = table;
      let query = supabase.from(t).select("*").order(orderBy.column, { ascending: orderBy.ascending }).limit(PAGE_SIZE);
      if (search && searchFields.length > 0) {
        query = query.search(search, searchFields);
      }
      const { data: d, error: qErr } = await query;
      if (qErr) { setError(qErr.message || "Failed to load data"); }
      else if (d) {
        if (!search) cache.set(cacheKey, { data: d, ts: Date.now() });
        setData(d as T[]);
      }
    } catch (err: any) { setError(err?.message || "Failed to load data"); }
    setLoading(false);
  }, [table, fieldsKey, orderBy.column, orderBy.ascending, cacheKey]);

  useEffect(() => {
    setSearchQuery("");
    fetch().catch(() => {});
  }, [fetch]);

  const search = (q: string) => {
    setSearchQuery(q);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => { fetch(q).catch(() => {}); }, SEARCH_DEBOUNCE_MS);
  };

  const remove = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return false;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (!error) {
      cache.delete(cacheKey);
      await fetch(searchQuery);
      return true;
    }
    setError(error.message || "Delete failed");
    return false;
  };

  return { data, loading, error, searchQuery, search, fetch, remove, supabase };
}
