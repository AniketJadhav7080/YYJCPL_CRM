import type { LucideIcon } from "lucide-react";

const PALETTES = [
  { tile: "from-blue-500 to-indigo-600", glow: "hover:shadow-blue-500/25" },
  { tile: "from-emerald-500 to-teal-600", glow: "hover:shadow-emerald-500/25" },
  { tile: "from-violet-500 to-purple-600", glow: "hover:shadow-violet-500/25" },
  { tile: "from-amber-500 to-orange-600", glow: "hover:shadow-amber-500/25" },
  { tile: "from-rose-500 to-pink-600", glow: "hover:shadow-rose-500/25" },
  { tile: "from-cyan-500 to-sky-600", glow: "hover:shadow-cyan-500/25" },
  { tile: "from-fuchsia-500 to-pink-600", glow: "hover:shadow-fuchsia-500/25" },
  { tile: "from-lime-500 to-green-600", glow: "hover:shadow-lime-500/25" },
  { tile: "from-indigo-500 to-blue-700", glow: "hover:shadow-indigo-500/25" },
  { tile: "from-orange-500 to-red-600", glow: "hover:shadow-orange-500/25" },
];

interface PremiumCardProps {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  variant?: number;
  subtitle?: React.ReactNode;
  onClick?: () => void;
  valueClass?: string;
}

export default function PremiumCard({ label, value, icon: Icon, variant = 0, subtitle, onClick, valueClass = "" }: PremiumCardProps) {
  const palette = PALETTES[Math.abs(variant) % PALETTES.length];
  return (
    <div
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${palette.glow} ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.tile}`} />
      <div className={`absolute -top-10 -right-10 w-28 h-28 rounded-full bg-gradient-to-br ${palette.tile} opacity-10 blur-2xl group-hover:opacity-25 transition-opacity duration-300`} />
      <div className="relative p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
            <p className={`mt-1.5 text-2xl font-bold text-slate-900 truncate ${valueClass}`}>{value}</p>
            {subtitle && <p className="mt-1.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <div className={`shrink-0 w-11 h-11 rounded-xl bg-gradient-to-br ${palette.tile} text-white flex items-center justify-center shadow-lg shadow-slate-900/10 group-hover:scale-110 transition-transform duration-300`}>
            <Icon size={20} />
          </div>
        </div>
      </div>
    </div>
  );
}