import { useState } from 'react';
import { Archive, ArchiveRestore, ArrowRightLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { CategorySelect, ColorPicker, EmojiPicker, Field, IconBubble, Modal, PageHeader, Segmented } from '../components/ui';
import type { Category } from '../lib/types';
import { uid } from '../lib/utils';

export default function Categories() {
  const { data, patch, toast } = useStore();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const [move, setMove] = useState<Category | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const roots = data.categories.filter((c) => c.kind === kind && !c.parent_id && c.archived === showArchived);
  const subs = (id: string) => data.categories.filter((c) => c.parent_id === id && (showArchived || !c.archived));
  const count = (id: string) => data.transactions.filter((t) => t.category_id === id).length;

  const Row = ({ c, sub }: { c: Category; sub?: boolean }) => (
    <li className={`flex items-center gap-3 py-2.5 ${sub ? 'pl-14 pr-4' : 'px-4'}`}>
      <IconBubble icon={c.icon} color={c.color} size={sub ? 30 : 38} />
      <span className={`flex-1 ${sub ? 'text-sm' : 'font-medium'} ${c.archived ? 'text-slate-400' : ''}`}>{c.name} <span className="text-xs text-slate-400">({count(c.id)})</span></span>
      {!sub && !c.archived && <button className="icon-btn" title="Nova subcategoria" onClick={() => setEdit({ kind, parent_id: c.id, color: c.color })}><Plus size={16} /></button>}
      <button className="icon-btn" title="Mover lançamentos" onClick={() => setMove(c)}><ArrowRightLeft size={16} /></button>
      <button className="icon-btn" title="Editar" onClick={() => setEdit(c)}><Pencil size={16} /></button>
      <button className="icon-btn" title={c.archived ? 'Desarquivar' : 'Arquivar'} onClick={() => { patch('categories', c.id, { archived: !c.archived }); toast(c.archived ? 'Categoria desarquivada' : 'Categoria arquivada'); }}>
        {c.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
      </button>
    </li>
  );

  return (
    <div>
      <PageHeader title="Categorias">
        <button className="btn btn-primary" onClick={() => setEdit({ kind })}><Plus size={16} /> Nova categoria</button>
      </PageHeader>
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Segmented value={kind} onChange={(v) => setKind(v as 'expense' | 'income')} options={[{ value: 'expense', label: 'Despesas' }, { value: 'income', label: 'Receitas' }]} />
        <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Ver arquivadas</label>
      </div>
      <div className="card">
        <ul className="divide-y divide-slate-100">
          {roots.map((c) => (
            <div key={c.id}>
              <Row c={c} />
              {subs(c.id).map((s) => <Row key={s.id} c={s} sub />)}
            </div>
          ))}
          {roots.length === 0 && <li className="p-6 text-center text-sm text-slate-400">Nenhuma categoria {showArchived ? 'arquivada' : ''}</li>}
        </ul>
      </div>
      {edit && <CategoryForm initial={edit} onClose={() => setEdit(null)} />}
      {move && <MoveTransactions from={move} onClose={() => setMove(null)} />}
    </div>
  );
}

function CategoryForm({ initial, onClose }: { initial: Partial<Category>; onClose(): void }) {
  const { data, add, patch, remove, toast } = useStore();
  const [c, setC] = useState<Category>({ id: initial.id ?? uid(), name: '', kind: 'expense', parent_id: null, color: '#64748b', icon: '🏷️', archived: false, ...initial });
  const parents = data.categories.filter((x) => x.kind === c.kind && !x.parent_id && x.id !== c.id && !x.archived);
  const hasChildren = data.categories.some((x) => x.parent_id === c.id);
  async function save() {
    if (!c.name.trim()) return toast('Dê um nome', 'error');
    const row = { ...c, name: c.name.trim() };
    if (initial.id) await patch('categories', c.id, row); else await add('categories', row);
    toast('Categoria salva');
    onClose();
  }
  function del() {
    const n = data.transactions.filter((t) => t.category_id === c.id).length;
    if (!confirm(`Excluir "${c.name}"?${n ? ` ${n} lançamento(s) ficarão sem categoria (use "Mover lançamentos" antes, se preferir).` : ''}${hasChildren ? ' As subcategorias também serão excluídas.' : ''}`)) return;
    const ids = [c.id, ...data.categories.filter((x) => x.parent_id === c.id).map((x) => x.id)];
    const txIds = data.transactions.filter((t) => ids.includes(t.category_id ?? '')).map((t) => t.id);
    patch('transactions', txIds, { category_id: null });
    remove('budgets', data.budgets.filter((b) => ids.includes(b.category_id ?? '')).map((b) => b.id));
    remove('categories', ids);
    onClose();
  }
  return (
    <Modal title={initial.id ? 'Editar categoria' : c.parent_id ? 'Nova subcategoria' : 'Nova categoria'} onClose={onClose} footer={<>{initial.id && <button className="btn btn-danger mr-auto" onClick={del}><Trash2 size={16} /> Excluir</button>}<button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <Field label="Nome"><input className="input" autoFocus value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
        {!initial.id && !initial.parent_id && (
          <Field label="Tipo"><select className="input" value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value as 'expense' })}><option value="expense">Despesa</option><option value="income">Receita</option></select></Field>
        )}
        {!hasChildren && (
          <Field label="Subcategoria de">
            <select className="input" value={c.parent_id ?? ''} onChange={(e) => setC({ ...c, parent_id: e.target.value || null })}>
              <option value="">Nenhuma (categoria principal)</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
            </select>
          </Field>
        )}
        <div><span className="label">Cor</span><ColorPicker value={c.color} onChange={(color) => setC({ ...c, color })} /></div>
        <div><span className="label">Ícone</span><EmojiPicker value={c.icon} onChange={(icon) => setC({ ...c, icon })} /></div>
      </div>
    </Modal>
  );
}

function MoveTransactions({ from, onClose }: { from: Category; onClose(): void }) {
  const { data, patch, toast } = useStore();
  const [to, setTo] = useState<string | null>(null);
  const txs = data.transactions.filter((t) => t.category_id === from.id);
  async function save() {
    if (!to) return toast('Escolha a categoria de destino', 'error');
    await patch('transactions', txs.map((t) => t.id), { category_id: to });
    toast(`${txs.length} lançamento(s) movidos`);
    onClose();
  }
  return (
    <Modal title={`Mover lançamentos de ${from.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={save} disabled={!txs.length}>Mover {txs.length}</button>}>
      <p className="text-sm text-slate-500 mb-3">{txs.length} lançamento(s) nesta categoria serão movidos para:</p>
      <CategorySelect kind={from.kind} value={to} onChange={setTo} allowEmpty={false} />
    </Modal>
  );
}
