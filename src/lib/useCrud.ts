import { useState, useEffect, useCallback, useRef } from "react";
import { supabase, getActiveDepartment } from "@/lib/supabase/client";

const cache = new Map<string, { data: any[]; ts: number }>();
const CACHE_TTL = 300_000;
const PAGE_SIZE = 1000;

export function useCrud<T extends Record<string, any>>(
  table: string,
  searchFields: string[],
  orderBy = { column: "created_at", ascending: false as boolean }
) {
  const cacheKey = `${table}|${getActiveDepartment() ?? ""}`;
  const cached = cache.get(cacheKey);
  const hasCached = !!(cached && Date.now() - cached.ts < CACHE_TTL);
  const initData = (hasCached ? cached!.data : []) as T[];
  const [data, setData] = useState<T[]>(initData);
  const [loading, setLoading] = useState(!hasCached);
  const [searchQuery, setSearchQuery] = useState("");

  const fieldsKey = searchFields.join(",");
  const fieldsRef = useRef(fieldsKey);
  fieldsRef.current = fieldsKey;

  const fetch = useCallback(async (search?: string) => {
    setLoading(true);
    try {
      const t = table;
      let query = supabase.from(t).select("*").order(orderBy.column, { ascending: orderBy.ascending }).limit(PAGE_SIZE);
      if (search && searchFields.length > 0) {
        const conditions = searchFields.map((f) => `${f}.ilike.%${search}%`).join(",");
        query = query.or(conditions);
      }
      const { data: d } = await query;
      if (d) {
        cache.set(cacheKey, { data: d, ts: Date.now() });
        setData(d as T[]);
      }
    } catch { /* query failed - keep current data */ }
    setLoading(false);
  }, [table, fieldsKey, orderBy.column, orderBy.ascending, cacheKey]);

  useEffect(() => {
    if (!hasCached) { fetch().catch(() => {}); }
  }, []);

  const search = (q: string) => {
    setSearchQuery(q);
    fetch(q).catch(() => {});
  };

  const remove = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return false;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (!error) {
      cache.delete(cacheKey);
      await fetch(searchQuery);
      return true;
    }
    return false;
  };

  return { data, loading, searchQuery, search, fetch, remove, supabase };
}
