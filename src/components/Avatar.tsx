import { fileUrl } from "../lib/supabase/client";
import { useEffect, useMemo, useState } from "react";

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}

export default function Avatar({ src, name, size = 36, className = "" }: AvatarProps) {
  const url = fileUrl(src);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  const cacheBustedUrl = useMemo(() => {
    if (!url) return null;
    return `${url}${url.includes("?") ? "&" : "?"}_t=${Date.now()}`;
  }, [url]);
  const initials = (name || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const font = size >= 40 ? "text-sm" : "text-xs";
  if (cacheBustedUrl && !failed) {
    return (
      <img
        src={cacheBustedUrl}
        alt={name || ""}
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full shrink-0 bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-semibold select-none ${font} ${className}`}
    >
      {initials}
    </div>
  );
}
