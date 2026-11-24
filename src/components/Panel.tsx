interface PanelProps {
  children: React.ReactNode;
  title?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export default function Panel({ children, title, action, className = "" }: PanelProps) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm mb-6 overflow-hidden ${className}`}>
      <div className="h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500" />
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}