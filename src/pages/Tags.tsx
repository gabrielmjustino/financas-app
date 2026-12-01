import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { ColorPicker, Empty, Field, Modal, Money, PageHeader } from '../components/ui';
import type { Tag } from '../lib/types';
import { sum, uid } from '../lib/utils';

export default function TagsPage() {
  const { data, month } = useStore();
  const [edit, setEdit] = useState<Partial<Tag> | null>(null);
  return (
    <div>
      <PageHeader title="Tags"><button className="btn btn-primary" onClick={() => setEdit({})}><Plus size={16} /> Nova tag</button></PageHeader>
      <div className="card">
        {data.tags.length === 0 ? <Empty icon="#️⃣" title="Nenhuma tag" text="Use tags para agrupar lançamentos de categorias diferentes (ex.: #viagem, #casamento)." /> : (
          <ul className="divide-y divide-slate-100">
            {data.tags.map((t) => {
              const txs = data.transactions.filter((x) => x.tag_ids.includes(t.id) && !x.ignored);
              const monthExp = sum(txs.filter((x) => x.date.startsWith(month) && x.type === 'expense').map((x) => x.amount));
              return (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-3 h-3 rounded-full" style={{ background: t.color }} />
                  <span className="flex-1 font-medium">#{t.name} <span className="text-xs text-slate-400">({txs.length})</span></span>
                  <span className="text-xs text-slate-500">gasto no mês <Money value={monthExp} /></span>
                  <button className="icon-btn" onClick={() => setEdit(t)}><Pencil size={16} /></button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {edit && <TagForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function TagForm({ initial, onClose }: { initial: Partial<Tag>; onClose(): void }) {
  const { data, add, patch, remove, toast } = useStore();
  const [t, setT] = useState<Tag>({ id: initial.id ?? uid(), name: '', color: '#0ea5e9', ...initial });
  async function save() {
    const name = t.name.trim().replace(/^#/, '');
    if (!name) return toast('Dê um nome', 'error');
    if (initial.id) await patch('tags', t.id, { ...t, name }); else await add('tags', { ...t, name });
    onClose();
  }
  async function del() {
    if (!confirm(`Excluir a tag #${t.name}? Ela será removida dos lançamentos.`)) return;
    for (const tx of data.transactions.filter((x) => x.tag_ids.includes(t.id))) await patch('transactions', tx.id, { tag_ids: tx.tag_ids.filter((i) => i !== t.id) });
    await remove('tags', t.id);
    onClose();
  }
  return (
    <Modal title={initial.id ? 'Editar tag' : 'Nova tag'} onClose={onClose} footer={<>{initial.id && <button className="btn btn-danger mr-auto" onClick={del}><Trash2 size={16} /> Excluir</button>}<button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <Field label="Nome"><input className="input" autoFocus value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="viagem" /></Field>
        <div><span className="label">Cor</span><ColorPicker value={t.color} onChange={(color) => setT({ ...t, color })} /></div>
      </div>
    </Modal>
  );
}
