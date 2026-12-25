const ROLE_STYLES = {
  admin: 'bg-amber-100 text-amber-800 border-amber-200',
  manager: 'bg-sky-100 text-sky-800 border-sky-200',
  staff: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

const ROLE_LABELS = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
};

export function RoleBadge({ role }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${
        ROLE_STYLES[role] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {ROLE_LABELS[role] || role}
    </span>
  );
}
