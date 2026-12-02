import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../../api/client';
import Button from '../../components/Button';
import Field, { PasswordField } from '../../components/Field';
import Icon from '../../components/Icon';
import IconButton from '../../components/manager/IconButton';
import ResetLinkButton from '../../components/manager/ResetLinkButton';
import Modal from '../../components/manager/Modal';
import SectionHeader from '../../components/manager/SectionHeader';
import TableCard from '../../components/manager/TableCard';
import Toggle from '../../components/manager/Toggle';
import { ErrorState, FormError, Loading } from '../../components/State';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useApi } from '../../hooks/useApi';
import { formatDate, formatPhone } from '../../utils/format';
import type { MembroEquipe, Paginacao } from '../../types';
import ToggleSalvando, { SeloInativo } from '../../components/manager/ToggleSalvando';
import { useAcao } from '../../hooks/useAcao';

// Gestão da equipe: só para quem tem pode_gerenciar_equipe.
export default function Team() {
  const toast = useToast();
  const { user } = useAuth();
  const { data, loading, error, reload, setData } = useApi(
    () => api.get<{ usuarios: MembroEquipe[]; paginacao: Paginacao }>('/admin/usuarios', { tipo: 'equipe', limite: 100 }),
    [],
  );
  const [editing, setEditing] = useState<MembroEquipe | 'novo' | null>(null);

  // Chaves da linha: mudam na hora, mostram "salvando" e o ✓, com "Desfazer"; se o servidor recusar, voltam.
  const acao = useAcao();
  const mudar = (id: number, campos: Partial<MembroEquipe>) =>
    setData((d) => d && { ...d, usuarios: d.usuarios.map((x) => (x.id_usuario === id ? { ...x, ...campos } : x)) });
  // A coluna "Pode excluir" só aparece para quem gerencia a equipe (a tela já é só deles; a checagem fica aqui também).
  const gerencia = !!user?.pode_gerenciar_equipe;
  const patch = (u: MembroEquipe, campo: 'ativo' | 'pode_gerenciar_equipe' | 'pode_excluir', valor: boolean, msg: string): void => {
    void acao.executar(`${campo}-${u.id_usuario}`, {
      aplicar: () => mudar(u.id_usuario, { [campo]: valor }),
      reverter: () => mudar(u.id_usuario, { [campo]: !valor }),
      chamada: () => api.patch(`/admin/usuarios/${u.id_usuario}`, { [campo]: valor }),
      sucesso: msg,
      desfazer: () => patch({ ...u, [campo]: valor }, campo, !valor, `${u.nome}: alteração desfeita`),
    });
  };

  return (
    <>
      <SectionHeader title="Equipe">
        <Button variant="accent" onClick={() => setEditing('novo')}><Icon name="plus" className="mr-1 inline h-5 w-5 align-text-bottom" />Novo usuário</Button>
      </SectionHeader>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <TableCard headers={['Nome', 'Cargo', 'Contato', 'Desde', 'Gerencia a equipe', ...(gerencia ? ['Pode excluir'] : []), 'Ativo', '']} isEmpty={!loading && data?.usuarios.length === 0} empty="Nenhum usuário.">
          {loading && <tr><td colSpan={gerencia ? 8 : 7}><Loading className="py-8" /></td></tr>}
          {data?.usuarios.map((u) => {
            const me = u.id_usuario === user?.id;
            return (
              <tr key={u.id_usuario} className={u.ativo ? '' : 'opacity-60'}>
                <td className="px-4 py-3 font-extrabold">{u.nome}{me && <span className="ml-1 text-xs font-medium text-muted">(você)</span>}{!u.ativo && <SeloInativo />}</td>
                <td className="px-4 text-sm">{u.cargo ?? '—'}</td>
                <td className="px-4 text-sm">{u.email}<span className="block text-muted">{formatPhone(u.telefone)}</span></td>
                <td className="px-4 text-sm text-muted">{formatDate(u.criado_em)}</td>
                <td className="px-4"><ToggleSalvando checked={u.pode_gerenciar_equipe} label={`${u.nome} gerencia a equipe`} estado={acao.estado(`pode_gerenciar_equipe-${u.id_usuario}`)}
                  onChange={(v) => patch(u, 'pode_gerenciar_equipe', v, v ? `${u.nome} agora gerencia a equipe` : `${u.nome} não gerencia mais a equipe`)} /></td>
                {gerencia && <td className="px-4"><ToggleSalvando checked={!!u.pode_excluir} label={`${u.nome} pode excluir`} estado={acao.estado(`pode_excluir-${u.id_usuario}`)}
                  onChange={(v) => patch(u, 'pode_excluir', v, v ? `${u.nome} agora pode excluir (com a senha)` : `${u.nome} não pode mais excluir`)} /></td>}
                <td className="px-4">{me ? <span className="text-xs text-muted">—</span> : <ToggleSalvando checked={u.ativo} label={`Ativar ${u.nome}`} estado={acao.estado(`ativo-${u.id_usuario}`)}
                  onChange={(v) => patch(u, 'ativo', v, v ? `${u.nome} reativado` : `${u.nome} desativado: perdeu o acesso`)} />}</td>
                <td className="px-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <IconButton icon="edit" label={`Editar ${u.nome}`} title="Editar conta" onClick={() => setEditing(u)} />
                  </div>
                </td>
              </tr>
            );
          })}
        </TableCard>
      )}
      {editing && <MemberModal gerencia={gerencia} membro={editing === 'novo' ? null : editing} souEu={editing !== 'novo' && editing.id_usuario === user?.id} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function MemberModal({ membro, souEu, gerencia: euGerencio = true, onClose, onSaved }: { membro: MembroEquipe | null; souEu: boolean; gerencia?: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ nome: membro?.nome ?? '', email: membro?.email ?? '', cargo: membro?.cargo ?? '', telefone: formatPhone(membro?.telefone), senha: '' });
  const [gerencia, setGerencia] = useState(membro?.pode_gerenciar_equipe ?? false);
  const [excluir, setExcluir] = useState(membro?.pode_excluir ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: k === 'telefone' ? formatPhone(e.target.value) : e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    const body: Record<string, unknown> = { nome: form.nome.trim(), email: form.email.trim(), cargo: form.cargo.trim() || null, pode_gerenciar_equipe: gerencia };
    if (euGerencio) body.pode_excluir = excluir;
    if (form.telefone) body.telefone = form.telefone;
    if (form.senha) body.senha = form.senha;
    try {
      if (membro) await api.patch(`/admin/usuarios/${membro.id_usuario}`, body);
      else await api.post('/admin/usuarios', body);
      toast(membro ? 'Usuário atualizado.' : 'Usuário da equipe criado.');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setFormError(errorMessage(err));
    }
  };

  return (
    <Modal title={membro ? 'Editar usuário' : 'Novo usuário da equipe'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <FormError message={formError} />
        <Field label="Nome" value={form.nome} onChange={set('nome')} error={errors.nome} />
        <Field label="E-mail (usado no login)" type="email" value={form.email} onChange={set('email')} error={errors.email} />
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Field label="Cargo" mandatory={false} placeholder="Ex.: Estoquista" value={form.cargo} onChange={set('cargo')} error={errors.cargo} />
          <Field label="Telefone" mandatory={false} value={form.telefone} onChange={set('telefone')} error={errors.telefone} />
        </div>
        {membro && (souEu ? (
          <p className="mt-4 rounded-card border border-black/10 p-4 text-sm text-muted">Para trocar a sua própria senha, use Minha conta. Se a esqueceu, outro gestor gera o link, ou o servidor usa o comando de recuperação.</p>
        ) : !membro.ativo ? (
          <p className="mt-4 rounded-card border border-black/10 p-4 text-sm text-muted">Reative o usuário para gerar um link de redefinição.</p>
        ) : (
          <div className="mt-4 rounded-card border border-black/10 p-4">
            <h4 className="font-extrabold">Redefinição de senha por link <span className="ml-1 rounded-pill bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">recomendado</span></h4>
            <p className="mb-3 text-sm text-muted">Para quem esqueceu a senha. Confirme quem é pelo WhatsApp, gere o link e envie: a própria pessoa escolhe a nova senha e a equipe não fica sabendo dela.</p>
            <ResetLinkButton rota={`/admin/usuarios/${membro.id_usuario}/redefinicao-senha`} nome={membro.nome} telefone={membro.telefone} />
            {form.telefone !== formatPhone(membro.telefone) && <p className="mt-2 text-xs text-muted">Salve as alterações para usar o novo telefone no WhatsApp.</p>}
          </div>
        ))}
        <p className="mt-3 rounded-box bg-amber-100 p-2 text-sm text-amber-800">A equipe passa a conhecer a senha digitada aqui. Prefira o link de redefinição.</p>
        <PasswordField label={membro ? 'Nova senha (deixe vazio para manter)' : 'Senha (8 a 72 caracteres)'} mandatory={!membro}
          autoComplete="new-password" value={form.senha} onChange={set('senha')} error={errors.senha} />
        <label className="mt-4 flex items-center gap-2 text-sm"><Toggle checked={gerencia} label="Gerencia a equipe" onChange={setGerencia} /> Pode gerenciar a equipe</label>
        {euGerencio && (
          <label className="mt-3 flex items-center gap-2 text-sm"><Toggle checked={excluir} label="Pode excluir" onChange={setExcluir} /> Pode excluir (sempre pedindo a própria senha)</label>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary">Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}
