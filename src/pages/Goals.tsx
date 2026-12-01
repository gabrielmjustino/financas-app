import { useState } from 'react';
import { CheckCircle2, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { ColorPicker, EmojiPicker, Empty, Field, IconBubble, Modal, Money, PageHeader, Progress } from '../components/ui';
import type { Goal } from '../lib/types';
import { currentMonth, fmtDate, fmtMoney, monthDiff, parseMoney, sum, todayISO, uid } from '../lib/utils';

export default function Goals() {
  const { data, patch, toast } = useStore();
  const [edit, setEdit] = useState<Partial<Goal> | null>(null);
  const [entry, setEntry] = useState<{ goal: Goal; sign: 1 | -1 } | null>(null);
  const [history, setHistory] = useState<Goal | null>(null);
  const savedOf = (id: string) => sum(data.goal_entries.filter((e) => e.goal_id === id).map((e) => e.amount));
  const active = data.goals.filter((g) => !g.done);
  const done = data.goals.filter((g) => g.done);

  const GoalCard = ({ g }: { g: Goal }) => {
    const saved = savedOf(g.id);
    const left = Math.max(0, g.target - saved);
    const monthsLeft = g.deadline ? Math.max(1, monthDiff(currentMonth(), g.deadline.slice(0, 7)) + 1) : null;
    return (
      <div className="card p-4">
        <div className="flex items-center gap-3">
          <IconBubble icon={g.icon} color={g.color} size={44} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{g.name}</p>
            <p className="text-xs text-slate-400">{g.deadline ? `Até ${fmtDate(g.deadline)}` : 'Sem prazo'}</p>
          </div>
          <button className="icon-btn" onClick={() => setEdit(g)}><Pencil size={16} /></button>
        </div>
        <div className="mt-4 flex justify-between text-sm"><Money value={saved} className="font-bold" /><span className="text-slate-400">de <Money value={g.target} /></span></div>
        <div className="mt-1"><Progress value={saved} max={g.target} color={g.color} /></div>
        <p className="text-xs text-slate-500 mt-2">
          {left <= 0 ? '🎉 Objetivo alcançado!' : <>Faltam <Money value={left} />{monthsLeft && <> · guarde <b><Money value={left / monthsLeft} /></b>/mês</>}</>}
        </p>
        <div className="flex gap-2 mt-3">
          <button className="btn btn-primary btn-sm flex-1" onClick={() => setEntry({ goal: g, sign: 1 })}><Plus size={14} /> Depositar</button>
          <button className="btn btn-outline btn-sm flex-1" onClick={() => setEntry({ goal: g, sign: -1 })}><Minus size={14} /> Retirar</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setHistory(g)}>Histórico</button>
        </div>
        {!g.done && left <= 0 && <button className="btn btn-outline btn-sm w-full mt-2" onClick={() => { patch('goals', g.id, { done: true }); toast('Objetivo concluído!'); }}><CheckCircle2 size={14} /> Marcar como concluído</button>}
      </div>
    );
  };

  return (
    <div>
      <PageHeader title="Objetivos"><button className="btn btn-primary" onClick={() => setEdit({})}><Plus size={16} /> Novo objetivo</button></PageHeader>
      {active.length === 0 ? (
        <div className="card"><Empty icon="🎯" title="Nenhum objetivo" text="Crie objetivos como reserva de emergência, viagem ou carro novo." action={<button className="btn btn-primary" onClick={() => setEdit({})}>Criar objetivo</button>} /></div>
      ) : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{active.map((g) => <GoalCard key={g.id} g={g} />)}</div>}
      {done.length > 0 && (
        <>
          <h2 className="font-semibold mt-6 mb-2 text-slate-500">Concluídos</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 opacity-80">{done.map((g) => <GoalCard key={g.id} g={g} />)}</div>
        </>
      )}
      {edit && <GoalForm initial={edit} onClose={() => setEdit(null)} />}
      {entry && <EntryForm goal={entry.goal} sign={entry.sign} onClose={() => setEntry(null)} />}
      {history && <History goal={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function GoalForm({ initial, onClose }: { initial: Partial<Goal>; onClose(): void }) {
  const { add, patch, remove, data, toast } = useStore();
  const [g, setG] = useState<Goal>({ id: initial.id ?? uid(), name: '', target: 0, deadline: null, color: '#16a34a', icon: '🎯', done: false, ...initial });
  const [target, setTarget] = useState(g.target ? String(g.target).replace('.', ',') : '');
  async function save() {
    if (!g.name.trim() || !(parseMoney(target) > 0)) return toast('Informe nome e valor', 'error');
    const row = { ...g, name: g.name.trim(), target: parseMoney(target) };
    if (initial.id) await patch('goals', g.id, row); else await add('goals', row);
    toast('Objetivo salvo');
    onClose();
  }
  function del() {
    if (!confirm('Excluir este objetivo e seu histórico?')) return;
    remove('goal_entries', data.goal_entries.filter((e) => e.goal_id === g.id).map((e) => e.id));
    remove('goals', g.id);
    onClose();
  }
  return (
    <Modal title={initial.id ? 'Editar objetivo' : 'Novo objetivo'} onClose={onClose} footer={<>{initial.id && <button className="btn btn-danger mr-auto" onClick={del}><Trash2 size={16} /></button>}{initial.id && g.done && <button className="btn btn-outline" onClick={() => setG({ ...g, done: false })}>Reabrir</button>}<button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <Field label="Nome"><input className="input" autoFocus value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="Ex.: Reserva de emergência" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor do objetivo"><input inputMode="decimal" className="input" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Data limite"><input type="date" className="input" value={g.deadline ?? ''} onChange={(e) => setG({ ...g, deadline: e.target.value || null })} /></Field>
        </div>
        <div><span className="label">Cor</span><ColorPicker value={g.color} onChange={(color) => setG({ ...g, color })} /></div>
        <div><span className="label">Ícone</span><EmojiPicker value={g.icon} onChange={(icon) => setG({ ...g, icon })} /></div>
      </div>
    </Modal>
  );
}

function EntryForm({ goal, sign, onClose }: { goal: Goal; sign: 1 | -1; onClose(): void }) {
  const { add, toast } = useStore();
  const [value, setValue] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  async function save() {
    const v = parseMoney(value);
    if (!(v > 0)) return toast('Informe um valor', 'error');
    await add('goal_entries', { goal_id: goal.id, amount: v * sign, date, note: note || null });
    toast(sign > 0 ? 'Depósito registrado' : 'Retirada registrada');
    onClose();
  }
  return (
    <Modal title={`${sign > 0 ? 'Depositar em' : 'Retirar de'} ${goal.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={save}>Confirmar</button>}>
      <div className="space-y-3">
        <Field label="Valor"><input inputMode="decimal" autoFocus className="input" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        <Field label="Data"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Observação"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function History({ goal, onClose }: { goal: Goal; onClose(): void }) {
  const { data, remove, settings } = useStore();
  const entries = data.goal_entries.filter((e) => e.goal_id === goal.id).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Modal title={`Histórico · ${goal.name}`} onClose={onClose}>
      {entries.length === 0 ? <Empty title="Nenhuma movimentação" /> : (
        <ul className="divide-y divide-slate-100">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="flex-1">{fmtDate(e.date)}{e.note && <span className="text-slate-400"> · {e.note}</span>}</span>
              <span className={e.amount >= 0 ? 'pos' : 'neg'}>{e.amount >= 0 ? '+' : '-'}{fmtMoney(Math.abs(e.amount), settings.currency)}</span>
              <button className="icon-btn" onClick={() => remove('goal_entries', e.id)}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
