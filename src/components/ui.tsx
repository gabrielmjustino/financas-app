import { useEffect, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useStore } from '../store';
import { COLORS, EMOJIS, addMonths, cls, monthLabel } from '../lib/utils';
import type { Category } from '../lib/types';

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose(): void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cls('bg-white w-full rounded-t-3xl md:rounded-2xl max-h-[92dvh] flex flex-col shadow-2xl', wide ? 'md:max-w-3xl' : 'md:max-w-lg')}>
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100">
          <h2 className="font-semibold text-base">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-100 flex gap-2 justify-end safe-bottom">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cls('block', className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange(v: boolean): void; label: ReactNode; hint?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-2 text-left cursor-pointer">
      <span>
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-slate-400">{hint}</span>}
      </span>
      <span className={cls('relative w-11 h-6 rounded-full transition-colors shrink-0', checked ? 'bg-brand-600' : 'bg-slate-300')}>
        <span className={cls('absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function Money({ value, currency, colored, className, sign }: { value: number; currency?: string; colored?: boolean; className?: string; sign?: boolean }) {
  const { money } = useStore();
  const txt = money(Math.abs(value), currency);
  return (
    <span className={cls('tabular-nums', colored && (value < 0 ? 'neg' : value > 0 ? 'pos' : ''), className)}>
      {value < 0 ? '-' : sign && value > 0 ? '+' : ''}{txt}
    </span>
  );
}

export function Progress({ value, max, color }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const c = color ?? (pct >= 100 ? '#dc2626' : pct >= 80 ? '#f59e0b' : '#16a34a');
  return (
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: c }} />
    </div>
  );
}

export function IconBubble({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span className="inline-grid place-items-center rounded-full shrink-0" style={{ width: size, height: size, background: `${color}22`, fontSize: size * 0.45 }}>
      {icon}
    </span>
  );
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4 text-slate-500">
      {icon && <div className="text-4xl mb-2">{icon}</div>}
      <p className="font-semibold text-slate-700">{title}</p>
      {text && <p className="text-sm mt-1">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function MonthPicker({ compact }: { compact?: boolean }) {
  const { month, setMonth } = useStore();
  return (
    <div className="flex items-center gap-1">
      <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
      <label className={cls('relative font-semibold text-center cursor-pointer', compact ? 'min-w-32 text-sm' : 'min-w-40')}>
        {monthLabel(month)}
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
      </label>
      <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} aria-label="Próximo mês"><ChevronRight size={18} /></button>
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange(c: string): void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLORS.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={cls('w-7 h-7 rounded-full cursor-pointer', value === c && 'ring-2 ring-offset-2 ring-slate-800')} style={{ background: c }} aria-label={c} />
      ))}
    </div>
  );
}

export function EmojiPicker({ value, onChange }: { value: string; onChange(e: string): void }) {
  return (
    <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
      {EMOJIS.map((e) => (
        <button key={e} type="button" onClick={() => onChange(e)} className={cls('w-9 h-9 rounded-lg text-lg cursor-pointer hover:bg-slate-100', value === e && 'bg-brand-100 ring-1 ring-brand-500')}>{e}</button>
      ))}
    </div>
  );
}

/** Select de categorias com subcategorias indentadas. */
export function CategorySelect({ kind, value, onChange, allowEmpty = true }: { kind: 'income' | 'expense'; value: string | null; onChange(id: string | null): void; allowEmpty?: boolean }) {
  const { data } = useStore();
  const roots = data.categories.filter((c) => c.kind === kind && !c.parent_id && (!c.archived || c.id === value));
  const subs = (p: Category) => data.categories.filter((c) => c.parent_id === p.id && (!c.archived || c.id === value));
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      {allowEmpty && <option value="">Sem categoria</option>}
      {roots.map((r) => [
        <option key={r.id} value={r.id}>{r.icon} {r.name}</option>,
        ...subs(r).map((s) => <option key={s.id} value={s.id}>{'    '}↳ {s.icon} {s.name}</option>),
      ])}
    </select>
  );
}

export function useCategory(id: string | null) {
  const { data } = useStore();
  return id ? data.categories.find((c) => c.id === id) : undefined;
}

export function ChoiceDialog({ title, text, options, onClose }: { title: string; text?: string; options: { label: string; onClick(): void; danger?: boolean }[]; onClose(): void }) {
  return (
    <Modal title={title} onClose={onClose}>
      {text && <p className="text-sm text-slate-500 mb-4">{text}</p>}
      <div className="flex flex-col gap-2">
        {options.map((o) => (
          <button key={o.label} className={cls('btn w-full', o.danger ? 'btn-danger' : 'btn-outline')} onClick={() => { o.onClick(); onClose(); }}>{o.label}</button>
        ))}
        <button className="btn btn-ghost w-full" onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 empty:hidden">
      <h1 className="sr-only">{title}</h1>
      <div className="flex items-center gap-2 flex-wrap">{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange(v: T): void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1 flex-wrap">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cls('px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer', value === o.value ? 'bg-white shadow text-slate-900' : 'text-slate-500')}>{o.label}</button>
      ))}
    </div>
  );
}
