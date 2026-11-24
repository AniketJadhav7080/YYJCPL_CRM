import { createContext, useContext, useEffect, useState } from "react";
import { supabase, readStoredSession, type User } from "../lib/supabase/client";

interface AuthContextType {
  user: User | null;
  role: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const applyUser = (u: User | null) => {
      setUser(u ?? null);
      setRole(u?.role ?? null);
    };

    supabase.auth.getSession().then((result) => {
      if (cancelled) return;
      applyUser(result.data?.session?.user ?? null);
      setLoading(false);
    }).catch(() => { if (!cancelled) setLoading(false); });

    const { data: subData } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "TOKEN_REFRESHED") return;
      applyUser(session?.user ?? null);
    });

    // Cross-tab sync: if another tab logs in/out (shared PC), or one tab's
    // session is purged, every open tab must reflect the CURRENT stored
    // session — otherwise a tab can display "Owner" while sending a
    // different/expired token, and every privileged action fails until reload.
    const onStorage = (e: StorageEvent) => {
      if (cancelled) return;
      if (e.key === "yyjcpl_token" || e.key === "yyjcpl_user") {
        applyUser(readStoredSession().user);
      }
    };
    window.addEventListener("storage", onStorage);

    return () => { cancelled = true; subData?.subscription?.unsubscribe(); window.removeEventListener("storage", onStorage); };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setRole(null);
  };

  return (
    <AuthContext.Provider value={{ user, role, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
