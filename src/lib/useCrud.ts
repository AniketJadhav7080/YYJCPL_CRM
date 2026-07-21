"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

export function useCrud<T extends Record<string, any>>(
  table: string,
  searchFields: string[],
  orderBy = { column: "created_at", ascending: false as boolean }
) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const supabase = createClient();

  const fetch = useCallback(async (search?: string) => {
    setLoading(true);
    let query = supabase.from(table).select("*").order(orderBy.column, { ascending: orderBy.ascending });
    if (search && searchFields.length > 0) {
      const conditions = searchFields.map((f) => `${f}.ilike.%${search}%`).join(",");
      query = query.or(conditions);
    }
    const { data: d } = await query;
    if (d) setData(d as T[]);
    setLoading(false);
  }, [table, searchFields.join(","), orderBy.column, orderBy.ascending]);

  useEffect(() => { fetch() }, []);

  const search = (q: string) => {
    setSearchQuery(q);
    fetch(q);
  };

  const remove = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return false;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (!error) { fetch(searchQuery); return true; }
    return false;
  };

  return { data, loading, searchQuery, search, fetch, remove, supabase };
}
