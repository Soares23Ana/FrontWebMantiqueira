import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError, errorMessage, fetchAllPages } from '../../api/client';
import Button from '../../components/Button';
import Field, { PasswordField } from '../../components/Field';
import Icon from '../../components/Icon';
import Modal from '../../components/manager/Modal';
import ResetLinkButton from '../../components/manager/ResetLinkButton';
import Pagination from '../../components/manager/Pagination';
import ManagerFilterBar, { BOTAO_BARRA, SELECT_BARRA } from '../../components/manager/ManagerFilterBar';
import SectionHeader from '../../components/manager/SectionHeader';
import TableCard from '../../components/manager/TableCard';
import MenuLinha from '../../components/manager/MenuLinha';
import StatusBadge from '../../components/StatusBadge';
import { ErrorState, FormError, Loading } from '../../components/State';
import { useToast } from '../../context/ToastContext';
import { useApi, useDebounced } from '../../hooks/useApi';
import { formatCnpj } from '../../utils/cnpj';
import { downloadCsv } from '../../utils/csv';
import { formatDate, formatPhone } from '../../utils/format';
import { plural } from '../../utils/plural';
import { PedidosDeSenha } from './PedidosDeSenha';
import CustomerSupport from './CustomerSupport';
import type { CarrinhoAtual } from './CustomerSupport';
import type { Cliente, Endereco, Paginacao, StatusPedido } from '../../types';
import ToggleSalvando, { SeloInativo } from '../../components/manager/ToggleSalvando';
import AvisoContagens from '../../components/manager/AvisoContagens';
import { lerContagensClientes } from '../../utils/contagens';
import type { ContagensClientes } from '../../utils/contagens';
import { useAcao } from '../../hooks/useAcao';

interface Detalhes {
  cliente: Cliente & { enderecos: Endereco[] };
  historico_pedidos: { id_pedido: number; status: StatusPedido; data_pedido: string; itens: { quantidade: number }[] }[];
  produtos_mais_solicitados: { id_produto: number; nome: string; quantidade_solicitada: number }[];
  carrinho_atual?: CarrinhoAtual | null;
  ultimo_evento_em?: string | null;
}

type ChipCliente = 'todos' | 'novos' | 'sem_cnpj' | 'senha' | 'inativos';
type OrdemCliente = 'mais_pedidos' | 'nome' | 'recentes';
const ORDENS: Record<OrdemCliente, string> = { mais_pedidos: 'Mais pedidos', nome: 'Nome (A–Z)', recentes: 'Mais recentes' };

/** GET /clientes/contagens: números dos chips (respeita a busca, ignora os chips). */
export type { ContagensClientes };

const chipDaUrl = (p: URLSearchParams): ChipCliente =>
  p.get('senha') === 'pendente' ? 'senha' : p.get('ativo') === 'false' || p.get('inativos') === 'true' ? 'inativos' : p.get('novos') === '7' ? 'novos' : p.get('sem_cnpj') === 'true' ? 'sem_cnpj' : 'todos';

export default function Customers() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  // Filtros na URL: ?busca, ?novos=7 (aviso do sino), ?sem_cnpj=true, ?senha=pendente, ?ativo=false (chip Inativos),
  // ?ativo=true ("Só ativos", vindo do cartão do Painel) e ?ordenar. O antigo ?inativos=true continua abrindo o chip.
  const [search, setSearch] = useState(params.get('busca') ?? '');
  const [chip, setChip] = useState<ChipCliente>(() => chipDaUrl(params));
  const novos = chip === 'novos';
  const semCnpj = chip === 'sem_cnpj';
  const senha = chip === 'senha';
  const inativos = chip === 'inativos';
  const [soAtivos, setSoAtivos] = useState(() => params.get('ativo') === 'true');
  // Já estava nesta tela e veio de novo pelo aviso "Novos cadastros" (/gestor/clientes?novos=7): liga o filtro.
  const novosNaUrl = params.get('novos') === '7';
  useEffect(() => {
    if (!novosNaUrl || novos) return;
    setChip('novos');
    setOrdem('recentes');
    setPage(1);
  }, [novosNaUrl]);
  const ordemUrl = params.get('ordenar') as OrdemCliente | null;
  const [ordem, setOrdem] = useState<OrdemCliente>(ordemUrl && ORDENS[ordemUrl] ? ordemUrl : novosNaUrl ? 'recentes' : 'mais_pedidos');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [aberto, setAberto] = useState<{ id: number; foco?: 'senha' } | null>(null);
  const busca = useDebounced(search.trim());
  const filtros = {
    busca,
    sem_cnpj: semCnpj || undefined,
    novos_dias: novos ? 7 : undefined,
    // O servidor filtra por ativo (nada de filtrar no navegador).
    ativo: inativos ? false : soAtivos ? true : undefined,
    ordenar: ordem,
  };
  const lista = useApi(
    () => api.get<{ clientes: Cliente[]; paginacao: Paginacao }>('/clientes', { ...filtros, pagina: page, limite: pageSize }),
    [busca, semCnpj, novos, inativos, soAtivos, ordem, page, pageSize],
    !senha,
  );
  const [versao, setVersao] = useState(0);
  const contagens = useApi(() => api.get<unknown>('/clientes/contagens', { busca }).then(lerContagensClientes), [busca, versao]);
  // Sem os números (erro ou formato inesperado), os chips aparecem sem contagem e a lista segue normal.
  const n = contagens.error ? undefined : contagens.data ?? undefined;

  useEffect(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      const por = (k: string, v: string) => (v ? next.set(k, v) : next.delete(k));
      por('busca', busca); por('novos', novos ? '7' : ''); por('sem_cnpj', semCnpj ? 'true' : ''); por('senha', senha ? 'pendente' : '');
      next.delete('inativos');
      por('ativo', inativos ? 'false' : soAtivos ? 'true' : '');
      por('ordenar', ordem === (novos ? 'recentes' : 'mais_pedidos') ? '' : ordem);
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, chip, soAtivos, ordem]);

  const escolherChip = (v: ChipCliente) => {
    const alvo = v === chip ? 'todos' : v; // clicar de novo no chip ligado volta para "Todos"
    setChip(alvo);
    if (alvo === 'inativos') setSoAtivos(false);
    // Como antes: "Novos (7 dias)" lista do cadastro mais recente para o mais antigo.
    if (alvo === 'novos') setOrdem('recentes');
    else if (novos && ordem === 'recentes') setOrdem('mais_pedidos');
    setPage(1);
  };
  const etiquetas = [
    ...(busca ? [{ id: 'busca', rotulo: `Busca: “${busca}”`, onRemover: () => { setSearch(''); setPage(1); } }] : []),
    ...(soAtivos ? [{ id: 'ativos', rotulo: 'Só ativos', onRemover: () => { setSoAtivos(false); setPage(1); } }] : []),
  ];
  const limparTudo = () => { setSearch(''); setChip('todos'); setSoAtivos(false); setOrdem('mais_pedidos'); setPage(1); };

  // Mesma regra dos produtos: muda na hora, a linha fica (esmaecida, "Inativo") até recarregar ou trocar o filtro.
  const acao = useAcao();
  const marcarAtivo = (id: number, ativo: boolean) => {
    const troca = (x: Cliente) => (x.id_usuario === id ? { ...x, ativo } : x);
    lista.setData((d) => d && { ...d, clientes: d.clientes.map(troca) });
  };
  const toggleActive = (c: Cliente, ativo: boolean): void => {
    void acao.executar(`cliente-${c.id_usuario}`, {
      aplicar: () => marcarAtivo(c.id_usuario, ativo),
      reverter: () => marcarAtivo(c.id_usuario, !ativo),
      chamada: () => api.put(`/clientes/${c.id_usuario}`, { ativo }),
      sucesso: ativo ? `${c.nome_exibicao}: acesso liberado` : `${c.nome_exibicao}: acesso bloqueado`,
      desfazer: () => toggleActive(c, !ativo),
      depois: () => setVersao((v) => v + 1),
    });
  };

  const exportCsv = async () => {
    try {
      const todos = await fetchAllPages<Cliente>('/clientes', 'clientes', filtros);
      downloadCsv('clientes.csv', ['Cliente', 'Responsável', 'CNPJ', 'E-mail', 'Telefone', 'Cidade', 'Pedidos', 'Cadastro', 'Ativo'],
        todos.map((c) => [c.nome_exibicao, c.nome, c.cnpj ?? c.cnpj_original ?? '', c.email, formatPhone(c.telefone), c.cidade ?? '', c.total_pedidos ?? 0, formatDate(c.criado_em), c.ativo ? 'Sim' : 'Não']));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const linhas = lista.data?.clientes;
  const total = lista.data?.paginacao.total;
  const carregando = lista.loading;
  const erro = lista.error;
  const pedidosSenha = n?.com_pedido_senha ?? 0;

  return (
    <>
      <SectionHeader title="Clientes" />
      {!senha && pedidosSenha > 0 && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-accent/30 bg-accent/5 px-4 py-3">
          <Icon name="alert" className="h-5 w-5 shrink-0 text-accent" />
          <p className="min-w-0 flex-1 font-extrabold">{pedidosSenha === 1 ? '1 cliente pediu nova senha' : `${plural(pedidosSenha, 'cliente', 'clientes')} pediram nova senha`}</p>
          <Button variant="primary" className="min-h-11 px-4 py-2 text-sm md:min-h-0" onClick={() => escolherChip('senha')}>Ver pedidos</Button>
        </div>
      )}
      <div className="mb-4">
        <ManagerFilterBar<ChipCliente>
          busca={{ valor: search, onChange: (v) => { setSearch(v); setPage(1); }, placeholder: 'Buscar por nome, razão social, e-mail, CNPJ ou cidade', placeholderCurto: 'Nome, CNPJ, e-mail ou cidade' }}
          ordenacao={(
            <select value={ordem} onChange={(e) => { setOrdem(e.target.value as OrdemCliente); setPage(1); }} aria-label="Ordenar" className={`${SELECT_BARRA} w-full md:w-auto`}>
              {(Object.keys(ORDENS) as OrdemCliente[]).map((o) => <option key={o} value={o}>{ORDENS[o]}</option>)}
            </select>
          )}
          acoes={(
            <button type="button" onClick={exportCsv} aria-label="Exportar clientes (CSV)" title="Exportar clientes (CSV)" className={`${BOTAO_BARRA} w-11 px-0`}>
              <Icon name="download" className="h-5 w-5" />
            </button>
          )}
          atencao={{
            rotulo: 'Atenção', valor: chip, onChange: escolherChip,
            opcoes: [
              { valor: 'todos', rotulo: 'Todos', total: n?.total },
              { valor: 'novos', rotulo: 'Novos (7 dias)', total: n?.novos_7_dias, cor: 'bg-brand' },
              { valor: 'sem_cnpj', rotulo: 'Sem CNPJ validado', total: n?.sem_cnpj, cor: 'bg-amber-500' },
              { valor: 'senha', rotulo: 'Com pedido de senha', total: n?.com_pedido_senha, cor: 'bg-red-600' },
              { valor: 'inativos', rotulo: 'Inativos', total: n?.inativos, cor: 'bg-black/40' },
            ],
          }}
          resumo={!senha && total !== undefined && (
            <p role="status" className="text-muted"><b className="text-ink">{total.toLocaleString('pt-BR')}</b> {total === 1 ? 'cliente' : 'clientes'}</p>
          )}
          etiquetas={etiquetas}
          onLimparFiltros={limparTudo}
        />
      </div>
      {contagens.error && <AvisoContagens onRetry={contagens.reload} className="-mt-2 mb-3" />}
      {semCnpj && <p className="mb-4 rounded-box bg-amber-50 p-3 text-sm text-amber-800">Sem CNPJ válido, o cliente não consegue entrar. Corrija no detalhe.</p>}

      {/* "Com pedido de senha": a API de clientes não tem esse filtro; a lista é a dos pedidos pendentes, no lugar da tabela. */}
      {senha ? <PedidosDeSenha onAbrir={(id) => setAberto({ id })} onTotal={() => setVersao((v) => v + 1)} mostrarVazio /> : erro ? <ErrorState error={erro} onRetry={lista.reload} /> : (
        <TableCard headers={['Cliente', 'CNPJ', 'Contato', 'Cidade', 'Pedidos', 'Ativo', '']} isEmpty={!carregando && linhas?.length === 0}
          empty={busca ? 'Nenhum cliente encontrado para essa busca.' : inativos ? 'Nenhum cliente inativo.' : soAtivos ? 'Nenhum cliente ativo.' : 'Nenhum cliente.'}
          footer={total !== undefined && total > 0 && <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage}
            onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}>
          {carregando && <tr><td colSpan={7}><Loading className="py-8" /></td></tr>}
          {!carregando && linhas?.map((c) => (
            <tr key={c.id_usuario} className={`transition-opacity ${c.ativo ? '' : 'opacity-60'}`}>
              <td className="px-4 py-3">
                <button type="button" onClick={() => setAberto({ id: c.id_usuario })} className="text-left font-extrabold hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                  {c.nome_exibicao}
                </button>
                {!c.ativo && <SeloInativo />}
                {c.razao_social && <p className="text-sm text-muted">{c.nome}</p>}
              </td>
              <td className="px-4 text-sm">
                {c.cnpj ?? <span className="rounded-pill bg-amber-100 px-2 py-0.5 font-medium text-amber-800">Pendente{c.cnpj_original ? `: ${c.cnpj_original}` : ''}</span>}
              </td>
              <td className="px-4 text-sm"><p>{c.email}</p><p className="text-muted">{formatPhone(c.telefone)}</p></td>
              <td className="px-4 text-sm">{c.cidade ?? <span className="text-muted">—</span>}</td>
              <td className="px-4 font-extrabold">{(c.total_pedidos ?? 0).toLocaleString('pt-BR')}</td>
              <td className="px-4"><ToggleSalvando checked={c.ativo} label={`Ativar ${c.nome_exibicao}`} estado={acao.estado(`cliente-${c.id_usuario}`)} onChange={(v) => toggleActive(c, v)} /></td>
              <td className="px-4 text-right">
                <MenuLinha rotulo={`Ações de ${c.nome_exibicao}`} itens={[
                  { rotulo: 'Ver detalhes e editar', onSelect: () => setAberto({ id: c.id_usuario }) },
                  { rotulo: 'Redefinir senha', onSelect: () => setAberto({ id: c.id_usuario, foco: 'senha' }) },
                  c.ativo
                    ? { rotulo: 'Bloquear acesso', perigo: true, onSelect: () => toggleActive(c, false) }
                    : { rotulo: 'Liberar acesso', onSelect: () => toggleActive(c, true) },
                ]} />
              </td>
            </tr>
          ))}
        </TableCard>
      )}
      {aberto && <CustomerModal id={aberto.id} foco={aberto.foco} onClose={() => setAberto(null)} onChanged={() => { lista.reload(); setVersao((v) => v + 1); }} />}
    </>
  );
}

function CustomerModal({ id, foco, onClose, onChanged }: { id: number; foco?: 'senha'; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data, loading, error, reload } = useApi(() => api.get<Detalhes>(`/clientes/${id}/detalhes`), [id]);
  // Aberto por "Redefinir senha" no menu da linha: rola até a parte de senha e foca o primeiro botão dela.
  useEffect(() => {
    if (foco !== 'senha' || !data) return;
    const alvo = document.getElementById(`senha-${id}`);
    alvo?.scrollIntoView?.({ block: 'start' });
    alvo?.parentElement?.querySelector<HTMLElement>(`#senha-${id} ~ * button`)?.focus();
  }, [foco, data, id]);
  const [form, setForm] = useState({ razao_social: '', cnpj: '', telefone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [senha, setSenha] = useState('');
  const [senhaMsg, setSenhaMsg] = useState('');
  const [senhaErr, setSenhaErr] = useState('');

  useEffect(() => {
    const c = data?.cliente;
    if (c) setForm({ razao_social: c.razao_social ?? '', cnpj: c.cnpj ?? (c.cnpj_original ? formatCnpj(c.cnpj_original) : ''), telefone: formatPhone(c.telefone) });
  }, [data]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    try {
      await api.put(`/clientes/${id}`, {
        razao_social: form.razao_social.trim() || null,
        ...(form.cnpj ? { cnpj: form.cnpj } : {}),
        ...(form.telefone ? { telefone: form.telefone } : {}),
      });
      toast('Dados do cliente atualizados.');
      reload();
      onChanged();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setFormError(errorMessage(err));
    }
  };

  const setTempPassword = async (e: FormEvent) => {
    e.preventDefault();
    setSenhaErr('');
    setSenhaMsg('');
    try {
      const r = await api.put<{ mensagem: string }>(`/clientes/${id}/senha`, { senha });
      setSenhaMsg(r.mensagem);
      setSenha('');
    } catch (err) {
      setSenhaErr(err instanceof ApiError ? err.fieldErrors.senha ?? err.message : errorMessage(err));
    }
  };

  const generate = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const rand = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => chars[b % chars.length]).join('');
    setSenha(`Mtq@${rand}`);
  };

  return (
    <Modal title={data?.cliente.nome_exibicao ?? 'Cliente'} onClose={onClose} wide>
      {loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          <p className="text-sm text-muted">Responsável: {data.cliente.nome} · {data.cliente.email} · cliente desde {formatDate(data.cliente.criado_em)}</p>

          <form onSubmit={save} noValidate className="mt-4 rounded-card border border-black/10 p-4">
            <h4 className="font-extrabold">Dados operacionais</h4>
            <FormError message={formError} />
            <div className="grid gap-x-3 sm:grid-cols-3">
              <Field label="Razão social" mandatory={false} value={form.razao_social} onChange={(e) => setForm({ ...form, razao_social: e.target.value })} error={errors.razao_social} />
              <Field label="CNPJ" value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: formatCnpj(e.target.value) })} error={errors.cnpj} />
              <Field label="Telefone" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: formatPhone(e.target.value) })} error={errors.telefone} />
            </div>
            <Button type="submit" variant="primary" className="mt-4 px-4 py-2 text-sm">Salvar dados</Button>
          </form>

          <div id={`senha-${id}`} className="scroll-mt-4" />
          {data.cliente.ativo && (
            <div className="mt-4 rounded-card border border-black/10 p-4">
              <h4 className="font-extrabold">Redefinição de senha por link <span className="ml-1 rounded-pill bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">recomendado</span></h4>
              <p className="mb-3 text-sm text-muted">Para o cliente que esqueceu a senha. Confirme quem é pelo WhatsApp, gere o link e envie: o próprio cliente escolhe a nova senha e a equipe não fica sabendo dela.</p>
              <ResetLinkButton rota={`/clientes/${id}/redefinicao-senha`} nome={data.cliente.nome_exibicao} telefone={data.cliente.telefone} />
            </div>
          )}

          <form onSubmit={setTempPassword} noValidate className="mt-4 rounded-card border border-black/10 p-4">
            <h4 className="font-extrabold">Senha temporária</h4>
            <p className="text-sm text-muted">Para o cliente que esqueceu a senha. Informe a senha por telefone/WhatsApp e oriente a troca em “Minha conta”.</p>
            <p className="mt-1 rounded-box bg-amber-100 p-2 text-sm text-amber-800">A equipe passa a conhecer esta senha. Prefira o link de redefinição.</p>
            <div className="flex flex-wrap items-end gap-2">
              <PasswordField visivelInicial className="min-w-48 flex-1" label="Nova senha (8 a 72 caracteres)" value={senha} onChange={(e) => setSenha(e.target.value)} error={senhaErr} autoComplete="new-password" />
              <Button type="button" variant="ghost" className="mb-0.5 px-4 py-2 text-sm" onClick={generate}>Gerar</Button>
              <Button type="submit" variant="primary" disabled={senha.length < 8} className="mb-0.5 px-4 py-2 text-sm disabled:opacity-40">Definir</Button>
            </div>
            {senhaMsg && <p role="status" className="mt-2 rounded-box bg-green-50 p-2 text-sm text-green-800">{senhaMsg}</p>}
          </form>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="mb-2 font-extrabold">Endereços</h4>
              <ul className="grid gap-2 text-sm">
                {data.cliente.enderecos.map((e) => (
                  <li key={e.id_endereco} className="rounded-box bg-surface p-3">
                    {e.principal && <span className="text-xs font-extrabold text-brand">PRINCIPAL </span>}
                    {e.logradouro}, {e.numero}{e.complemento ? ` – ${e.complemento}` : ''}
                    <span className="block text-muted">{e.bairro} · {e.cidade}/{e.estado} · {e.cep}</span>
                  </li>
                ))}
                {data.cliente.enderecos.length === 0 && <li className="text-muted">Sem endereço.</li>}
              </ul>
              <h4 className="mb-2 mt-4 font-extrabold">Mais pedidos</h4>
              <ul className="grid gap-1 text-sm">
                {data.produtos_mais_solicitados.slice(0, 6).map((p) => (
                  <li key={p.id_produto} className="flex justify-between gap-2"><span className="truncate">{p.nome}</span><b>{p.quantidade_solicitada} un.</b></li>
                ))}
                {data.produtos_mais_solicitados.length === 0 && <li className="text-muted">Ainda não comprou.</li>}
              </ul>
            </div>
            <div>
              <h4 className="mb-2 font-extrabold">Últimos pedidos</h4>
              <ul className="grid gap-1">
                {data.historico_pedidos.slice(0, 10).map((p) => (
                  <li key={p.id_pedido}>
                    <Link to={`/gestor/pedidos?pedido=${p.id_pedido}`} className="flex items-center gap-2 rounded-box p-2 text-sm hover:bg-surface">
                      <b>#{p.id_pedido}</b>
                      <span className="flex-1 text-muted">{formatDate(p.data_pedido)} · {p.itens.reduce((s, i) => s + i.quantidade, 0)} un.</span>
                      <StatusBadge status={p.status} />
                    </Link>
                  </li>
                ))}
                {data.historico_pedidos.length === 0 && <li className="text-sm text-muted">Nenhum pedido.</li>}
              </ul>
            </div>
          </div>
          <CustomerSupport id={id} carrinho={data.carrinho_atual} ultimoEvento={data.ultimo_evento_em} />
        </>
      )}
    </Modal>
  );
}
