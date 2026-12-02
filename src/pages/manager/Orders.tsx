import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage, fetchAllPages, imageUrl } from '../../api/client';
import Button from '../../components/Button';
import { TextAreaField } from '../../components/Field';
import Icon from '../../components/Icon';
import { AvisarClientePrompt, ClienteAvisadoBadge, ParadoBadge, useAvisarCliente } from '../../components/manager/AvisarCliente';
import Modal from '../../components/manager/Modal';
import Pagination from '../../components/manager/Pagination';
import BotaoPeriodo, { descreverPeriodo, SEM_PERIODO } from '../../components/manager/BotaoPeriodo';
import type { Periodo } from '../../components/manager/BotaoPeriodo';
import ManagerFilterBar, { MenuAcoes } from '../../components/manager/ManagerFilterBar';
import SectionHeader from '../../components/manager/SectionHeader';
import TableCard from '../../components/manager/TableCard';
import OrderTimeline from '../../components/OrderTimeline';
import StatusBadge from '../../components/StatusBadge';
import { ErrorState, FormError, Loading } from '../../components/State';
import { useToast } from '../../context/ToastContext';
import { useApi, useDebounced } from '../../hooks/useApi';
import { useDesktop } from '../../hooks/useMediaQuery';
import { downloadCsv } from '../../utils/csv';
import { formatDate, formatDateOnly, formatDateTime, formatPhone } from '../../utils/format';
import { STATUS_FLUXO, TODOS_STATUS } from '../../types';
import type { Configuracao, Paginacao, Pedido, StatusPedido } from '../../types';
import { palavra, plural } from '../../utils/plural';
import { ehAtalhoPeriodo, intervaloDoAtalho } from '../../utils/periodo';
import EtapasPedidos from './EtapasPedidos';
import AvisoContagens from '../../components/manager/AvisoContagens';
import { lerContagensPedidos } from '../../utils/contagens';
import { useManager } from './ManagerLayout';
import { IndicadorAcao } from '../../components/manager/ToggleSalvando';
import { useAcao } from '../../hooks/useAcao';


/** Próximo passo do fluxo: o que a API mandou (proximo_status) ou o seguinte da lista fixa. */
export function proximoStatus(p: Pick<Pedido, 'status' | 'proximo_status'>): StatusPedido | null {
  if (p.proximo_status !== undefined) return p.proximo_status;
  const i = (STATUS_FLUXO as readonly string[]).indexOf(p.status);
  return i >= 0 && i < STATUS_FLUXO.length - 1 ? STATUS_FLUXO[i + 1] : null;
}

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const ehStatus = (v: string | null): v is StatusPedido => !!v && (TODOS_STATUS as string[]).includes(v);

/** Período da URL: ?periodo=hoje|7d|30d|mes, ou ?periodo=personalizado&de=&ate= (de/ate sozinhos também valem). */
function periodoDaUrl(params: URLSearchParams): Periodo {
  const atalho = params.get('periodo');
  const de = params.get('de') ?? '';
  const ate = params.get('ate') ?? '';
  if (ehAtalhoPeriodo(atalho) && atalho !== 'personalizado') return { atalho, de: '', ate: '' };
  return de || ate ? { atalho: 'personalizado', de, ate } : SEM_PERIODO;
}

export default function Orders() {
  const toast = useToast();
  const { refreshCounters } = useManager();
  const desktop = useDesktop();
  const [params, setParams] = useSearchParams();
  // Todos os filtros ficam na URL, sem criar histórico: ?status, ?busca, ?periodo (+ ?de/?ate no personalizado),
  // ?novos=1 e ?parado=true (este é o endereço do aviso "Pedidos parados" da central de avisos).
  // Etapa, "novos" e "parados" são visões exclusivas: só uma por vez (na URL, vale parado > novos > etapa).
  const statusUrl = params.get('status');
  const paradoUrl = params.get('parado') === 'true';
  const novosUrl = !paradoUrl && params.get('novos') === '1';
  const [search, setSearch] = useState(params.get('busca') ?? '');
  const [status, setStatus] = useState<StatusPedido | null>(!paradoUrl && !novosUrl && ehStatus(statusUrl) ? statusUrl : null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDaUrl(params));
  const [soNovos, setSoNovos] = useState(novosUrl);
  const [soParados, setSoParados] = useState(paradoUrl);
  // Horas para "parado" (Configurações): só para o texto da dica.
  const config = useApi(() => api.get<{ configuracoes: Configuracao[] }>('/configuracoes'), []);
  const horasParado = Number(config.data?.configuracoes?.find((c) => c.chave === 'horas_pedido_parado')?.valor) || null;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const busca = useDebounced(search.trim());
  // Os atalhos calculam as datas na hora (hoje em Brasília); o personalizado usa as datas escolhidas.
  const { de, ate } = periodo.atalho && periodo.atalho !== 'personalizado' ? intervaloDoAtalho(periodo.atalho) : { de: periodo.de, ate: periodo.ate };
  const filtros = {
    busca, status: status ?? '', de, ate,
    ...(soNovos ? { visto: false } : {}),
    ...(soParados ? { parado: true } : {}),
  };

  const lista = useApi(
    () => api.get<{ pedidos: Pedido[]; paginacao: Paginacao }>('/pedidos', { ...filtros, pagina: page, limite: pageSize }),
    [busca, status, de, ate, soNovos, soParados, page, pageSize],
  );
  // Números da faixa e dos selos: mudam com o período e a busca (e depois de avançar um pedido). Sem consulta periódica.
  const [versao, setVersao] = useState(0);
  // Resposta fora do formato vira erro: a faixa e os selos ficam sem número e aparece "Tentar de novo".
  const contagens = useApi(() => api.get<unknown>('/pedidos/contagens', { de, ate, busca }).then(lerContagensPedidos), [de, ate, busca, versao]);
  const nums = contagens.error ? undefined : contagens.data ?? undefined;
  const recarregar = () => { lista.reload(); setVersao((v) => v + 1); };

  const setParam = (chave: string, valor: string | null) => {
    const next = new URLSearchParams(params);
    if (valor) next.set(chave, valor);
    else next.delete(chave);
    setParams(next);
  };
  const openId = Number(params.get('pedido')) || null;
  const setOpen = (id: number | null) => setParam('pedido', id ? String(id) : null);
  // Já estava nesta tela e veio de novo pelo aviso (/gestor/pedidos?parado=true): liga o filtro.
  useEffect(() => {
    if (!paradoUrl) return;
    setSoParados(true);
    setSoNovos(false);
    setStatus(null);
    setPage(1);
  }, [paradoUrl]);
  useEffect(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      const por = (k: string, v: string) => (v ? next.set(k, v) : next.delete(k));
      const personalizado = periodo.atalho === 'personalizado';
      por('busca', busca); por('status', status ?? ''); por('periodo', periodo.atalho ?? '');
      por('de', personalizado ? periodo.de : ''); por('ate', personalizado ? periodo.ate : '');
      por('novos', soNovos ? '1' : ''); por('parado', soParados ? 'true' : '');
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, status, periodo, soNovos, soParados]);

  // Toda mudança de filtro volta para a página 1.
  const mudar = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const textoPeriodo = descreverPeriodo(periodo);
  const escolherEtapa = (s: StatusPedido | null) => {
    setStatus(s);
    if (s) { setSoNovos(false); setSoParados(false); }
    setPage(1);
  };
  const alternarNovos = () => {
    const ligar = !soNovos;
    setSoNovos(ligar);
    if (ligar) { setStatus(null); setSoParados(false); }
    setPage(1);
  };
  const alternarParados = () => {
    const ligar = !soParados;
    setSoParados(ligar);
    if (ligar) { setStatus(null); setSoNovos(false); }
    setPage(1);
  };
  const etiquetas = [
    ...(status ? [{ id: 'status', rotulo: `Etapa: ${status}`, onRemover: () => escolherEtapa(null) }] : []),
    ...(textoPeriodo ? [{ id: 'periodo', rotulo: `Período: ${textoPeriodo}`, onRemover: () => mudar(setPeriodo)(SEM_PERIODO) }] : []),
    ...(busca ? [{ id: 'busca', rotulo: `Busca: “${busca}”`, onRemover: () => mudar(setSearch)('') }] : []),
    ...(soNovos ? [{ id: 'novos', rotulo: 'Só novos', onRemover: () => mudar(setSoNovos)(false) }] : []),
    ...(soParados ? [{ id: 'parados', rotulo: 'Parados', onRemover: () => mudar(setSoParados)(false) }] : []),
  ];
  const limparTudo = () => { setSearch(''); setStatus(null); setPeriodo(SEM_PERIODO); setSoNovos(false); setSoParados(false); setPage(1); };

  // Selos de alerta ao lado da busca: ligam/desligam as visões "novos" e "parados" (exclusivas com a etapa). Só aparecem
  // com N > 0 (ou com a visão ligada, para poder desligar). A dica explica o que conta.
  const selo = (n: number | undefined, singular: string, pluralTxt: string, dica: string, ligado: boolean, cor: string, onClick: () => void) => {
    if (!ligado && !n) return null;
    return (
      <button type="button" aria-pressed={ligado} onClick={onClick} title={dica} aria-description={dica}
        className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-pill px-3 text-sm font-medium transition md:min-h-10 ${FOCO} ${
          ligado ? 'bg-brand text-white' : 'bg-white text-ink ring-1 ring-inset ring-black/10 hover:bg-black/5'}`}>
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${ligado ? 'bg-current' : cor}`} />
        <b className="tabular-nums">{(n ?? 0).toLocaleString('pt-BR')}</b> {palavra(n ?? 0, singular, pluralTxt)}
      </button>
    );
  };
  const dicaParados = horasParado ? `Pedidos com mais de ${plural(horasParado, 'hora', 'horas')} sem avançar` : 'Pedidos sem avançar há mais tempo do que o configurado';
  const temFiltro = etiquetas.length > 0;
  const vazio = (
    <div className="grid justify-items-center gap-3 p-8 text-center text-muted">
      <p>{temFiltro ? 'Nenhum pedido com esses filtros.' : 'Nenhum pedido ainda.'}</p>
      {temFiltro && <Button variant="ghost" onClick={limparTudo} className="min-h-11 px-4 py-2 text-sm">Limpar filtros</Button>}
    </div>
  );
  const total = lista.data?.paginacao.total ?? 0;
  const paginacao = lista.data && total > 0 && (
    <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); resetPage(); }} />
  );

  // Avançar direto pela lista (útil no celular): o primeiro toque pede confirmação, o segundo avança.
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [avancando, setAvancando] = useState<number | null>(null);
  const acao = useAcao();
  const [avisoDe, setAvisoDe] = useState<{ id: number; titulo: string } | null>(null);
  const avancar = async (o: Pedido) => {
    const prox = proximoStatus(o);
    if (!prox) return;
    if (confirmando !== o.id_pedido) {
      setConfirmando(o.id_pedido);
      return;
    }
    setConfirmando(null);
    // A linha muda de etapa na hora e continua na lista (mesmo que saia do filtro) até recarregar ou trocar o filtro;
    // só as contagens da faixa são recarregadas. Se o servidor recusar, volta para a etapa anterior.
    const mudarStatus = (status: StatusPedido, proximo?: StatusPedido | null) =>
      lista.setData((d) => d && { ...d, pedidos: d.pedidos.map((x) => (x.id_pedido === o.id_pedido ? { ...x, status, proximo_status: proximo } : x)) });
    const titulo = `Pedido #${o.id_pedido}: ${prox}.`;
    setAvancando(o.id_pedido);
    await acao.executar(`pedido-${o.id_pedido}`, {
      aplicar: () => mudarStatus(prox, proximoStatus({ status: prox })),
      reverter: () => mudarStatus(o.status, o.proximo_status),
      chamada: () => api.patch(`/pedidos/${o.id_pedido}/status`, { status: prox }),
      sucesso: titulo,
      depois: () => { setAvisoDe({ id: o.id_pedido, titulo }); setVersao((v) => v + 1); refreshCounters(); },
    });
    setAvancando(null);
  };

  // Exporta todos os pedidos do filtro atual (sem valores financeiros).
  const exportCsv = async () => {
    try {
      const todos = await fetchAllPages<Pedido>('/pedidos', 'pedidos', filtros);
      downloadCsv('pedidos.csv', ['Pedido', 'Cliente', 'CNPJ', 'Data', 'Unidades', 'Itens', 'Status', 'Data desejada', 'Parado', 'Cliente avisado'],
        todos.map((o) => [o.id_pedido, o.cliente?.nome_exibicao ?? '', o.cliente?.cnpj ?? '', formatDate(o.data_pedido), o.total_itens, o.itens.length, o.status,
          formatDateOnly(o.data_entrega_desejada), o.parado ? 'Sim' : 'Não', o.cliente_avisado === undefined ? '' : o.cliente_avisado ? 'Sim' : 'Não']));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const resetPage = () => setPage(1);

  // curto: na tabela do computador o texto é só "Avançar"/"Confirmar" (o destino fica no aria-label e na dica), para não quebrar a linha.
  const botaoAvancar = (o: Pedido, extra = '', curto = false) => {
    const prox = proximoStatus(o);
    if (!prox) return null;
    const conf = confirmando === o.id_pedido;
    if (acao.estado(`pedido-${o.id_pedido}`) === 'ok') {
      return <span className={`inline-flex min-h-9 items-center gap-1 px-3 text-sm font-medium text-green-700 dark:text-green-400 ${extra}`}><IndicadorAcao estado="ok" /> {o.status}</span>;
    }
    return (
      <Button variant={conf ? 'accent' : 'ghost'} disabled={avancando === o.id_pedido} onClick={() => avancar(o)}
        aria-label={conf ? `Confirmar: marcar o pedido #${o.id_pedido} como “${prox}”` : `Avançar o pedido #${o.id_pedido} para “${prox}”`}
        title={curto ? `${conf ? 'Confirmar' : 'Avançar'} para “${prox}”` : undefined}
        className={`px-3 py-1 text-sm disabled:opacity-50 ${extra}`}>
        {avancando === o.id_pedido ? 'Salvando...' : curto ? (conf ? 'Confirmar' : 'Avançar') : conf ? `Confirmar: ${prox}` : `Avançar → ${prox}`}
      </Button>
    );
  };

  return (
    <>
      <SectionHeader title="Pedidos">
        <div className="flex items-center gap-2">
          <Link to="/gestor/pedidos/lista-separacao" target="_blank"
            className="inline-flex min-h-11 items-center rounded-cta bg-brand px-5 py-2.5 font-extrabold text-white transition hover:bg-brand-dark">
            <Icon name="printer" className="mr-1 inline h-5 w-5" />Lista de separação
          </Link>
          <MenuAcoes soIcone rotulo="Exportar" icone="download" itens={[{ rotulo: 'Pedidos do filtro atual (CSV)', onSelect: exportCsv }]} />
        </div>
      </SectionHeader>

      <div className="mb-4 grid gap-4">
        <EtapasPedidos contagens={nums} valor={status} onChange={escolherEtapa} />
        {contagens.error && <AvisoContagens onRetry={contagens.reload} className="-mt-2" />}
        <ManagerFilterBar<string>
          busca={{ valor: search, onChange: mudar(setSearch), placeholder: 'Nº do pedido, cliente, e-mail ou CNPJ', placeholderCurto: 'Pedido, cliente ou CNPJ' }}
          acoes={(
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {selo(nums?.novos, 'novo', 'novos', 'Pedidos que a equipe ainda não abriu', soNovos, 'bg-accent', alternarNovos)}
              {selo(nums?.parados, 'parado', 'parados', dicaParados, soParados, 'bg-amber-500', alternarParados)}
              <BotaoPeriodo valor={periodo} onChange={mudar(setPeriodo)} />
            </div>
          )}
          resumo={lista.data && (
            <p role="status" className="text-muted"><b className="text-ink">{total.toLocaleString('pt-BR')}</b> {palavra(total, 'pedido', 'pedidos')}</p>
          )}
          etiquetas={etiquetas}
          onLimparFiltros={limparTudo}
        />
        {soParados && (
          <p className="rounded-box bg-accent/5 p-3 text-sm text-accent">
            {dicaParados} (ajuste em Configurações, “Horas para considerar um pedido parado”).
          </p>
        )}
      </div>

      {lista.error ? <ErrorState error={lista.error} onRetry={lista.reload} /> : desktop ? (
        <TableCard headers={['Pedido', 'Cliente', 'Data', 'Unidades', 'Status', 'Ações']} isEmpty={!lista.loading && lista.data?.pedidos.length === 0}
          colunas={['w-28', 'min-w-[14rem]', 'w-44', 'w-24 text-right', 'w-48', 'w-px text-right']}
          empty={vazio} footer={paginacao}>
          {lista.loading && <tr><td colSpan={6}><Loading className="py-8" /></td></tr>}
          {!lista.loading && lista.data?.pedidos.map((o) => (
            <tr key={o.id_pedido} className="align-middle transition hover:bg-surface/60">
              <td className="whitespace-nowrap px-4 py-3 font-extrabold">
                <span aria-hidden="true" className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${o.visto === false ? 'bg-accent' : 'bg-transparent'}`} />
                #{o.id_pedido}
              </td>
              <td className="px-4">
                <p className={o.visto === false ? 'font-extrabold' : 'font-medium'}>
                  {o.cliente?.nome_exibicao ?? '—'}
                  {o.visto === false && <span className="ml-2 rounded-pill bg-accent px-2 py-0.5 align-middle text-xs font-extrabold text-white">Novo</span>}
                </p>
                <p className="text-sm text-muted">{o.cliente?.cnpj}</p>
              </td>
              <td className="whitespace-nowrap px-4 text-muted">{formatDate(o.data_pedido)}</td>
              <td className="px-4 text-right tabular-nums">{o.total_itens}</td>
              <td className="px-4 py-2">
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge status={o.status} />
                  <ParadoBadge parado={o.parado} />
                  <ClienteAvisadoBadge avisado={o.cliente_avisado} />
                </div>
              </td>
              <td className="px-4 text-right">
                <div className="flex justify-end gap-2 whitespace-nowrap">
                  {botaoAvancar(o, '', true)}
                  <Button variant="primary" className="px-3 py-1 text-sm" onClick={() => setOpen(o.id_pedido)}>Detalhes</Button>
                </div>
              </td>
            </tr>
          ))}
        </TableCard>
      ) : (
        // Celular: cartões em vez da tabela larga, com o essencial (status, avançar e detalhes).
        <div className="overflow-hidden rounded-card border border-black/10 bg-white">
          {lista.loading && <Loading className="py-8" />}
          {!lista.loading && lista.data?.pedidos.length === 0 && vazio}
          <ul className="divide-y divide-black/10">
            {!lista.loading && lista.data?.pedidos.map((o) => (
              <li key={o.id_pedido} className="grid gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold">
                      #{o.id_pedido}
                      {o.visto === false && <span className="ml-2 rounded-pill bg-accent px-2 py-0.5 align-middle text-xs font-extrabold text-white">Novo</span>}
                    </p>
                    <p className="break-words font-medium">{o.cliente?.nome_exibicao ?? '—'}</p>
                    <p className="text-sm text-muted">{formatDate(o.data_pedido)} · {o.total_itens} unidades</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <div className="flex flex-wrap gap-1"><ParadoBadge parado={o.parado} /><ClienteAvisadoBadge avisado={o.cliente_avisado} /></div>
                <div className="flex flex-wrap gap-2">
                  {botaoAvancar(o, 'min-h-11 flex-1')}
                  <Button variant="primary" className="min-h-11 flex-1 px-3 py-1 text-sm" onClick={() => setOpen(o.id_pedido)}>Detalhes</Button>
                </div>
              </li>
            ))}
          </ul>
          {paginacao}
        </div>
      )}

      {avisoDe && (
        <Modal title="Andamento atualizado" onClose={() => setAvisoDe(null)}>
          <AvisarClientePrompt idPedido={avisoDe.id} titulo={avisoDe.titulo} onAvisado={recarregar} onFechar={() => setAvisoDe(null)} />
        </Modal>
      )}
      {openId && <OrderDetailModal id={openId} onClose={() => setOpen(null)} onChanged={recarregar} />}
    </>
  );
}

const CANCELAVEIS: StatusPedido[] = ['Aguardando Separação', 'Em Separação'];

function OrderDetailModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { refreshCounters } = useManager();
  const { data, loading, error, reload } = useApi(() => api.get<{ pedido: Pedido }>(`/pedidos/${id}`), [id]);
  // Abrir o detalhe faz o back marcar o pedido como visto: só então o selo do menu e a etiqueta da lista são atualizados.
  const avisado = useRef<number | null>(null);
  const loadedId = data?.pedido.id_pedido;
  useEffect(() => {
    if (loadedId === undefined || avisado.current === loadedId) return;
    avisado.current = loadedId;
    refreshCounters();
    onChanged();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId]);
  const [observacao, setObservacao] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  // Depois de avançar ou cancelar: pergunta se a equipe quer avisar o cliente no WhatsApp.
  const [aviso, setAviso] = useState('');
  const aposAvisar = () => { reload(); onChanged(); };
  const avisoDireto = useAvisarCliente(aposAvisar);

  const after = (msg: string) => {
    toast(msg);
    setAviso(msg);
    setObservacao('');
    setMotivo('');
    setCancelOpen(false);
    reload();
    onChanged();
    refreshCounters();
  };

  const advance = async (p: Pedido) => {
    if (!p.proximo_status) return;
    setBusy(true);
    setActionError('');
    try {
      await api.patch(`/pedidos/${p.id_pedido}/status`, { status: p.proximo_status, ...(observacao.trim() ? { observacao: observacao.trim() } : {}) });
      after(`Pedido #${p.id_pedido}: ${p.proximo_status}.`);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (p: Pedido) => {
    if (motivo.trim().length < 3) return setActionError('O motivo do cancelamento é obrigatório (3 a 500 caracteres).');
    setBusy(true);
    setActionError('');
    try {
      await api.post(`/pedidos/${p.id_pedido}/cancelar`, { motivo: motivo.trim() });
      after(`Pedido #${p.id_pedido} cancelado. Estoque devolvido.`);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Pedido #${id}`} onClose={onClose} wide>
      {loading && !data && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (() => {
        const p = data.pedido;
        const c = p.cliente;
        return (
          <>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-extrabold">{c?.nome_exibicao ?? 'Cliente'}</p>
                {c && c.razao_social && c.nome !== c.razao_social && <p className="text-sm text-muted">Responsável: {c.nome}</p>}
                <p className="break-words text-sm text-muted">{c?.cnpj} · {c?.email} · {formatPhone(c?.telefone)}</p>
                <p className="text-sm text-muted">Feito em {formatDateTime(p.data_pedido)}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusBadge status={p.status} />
                <ParadoBadge parado={p.parado} />
                <ClienteAvisadoBadge avisado={p.cliente_avisado} />
              </div>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <Link to={`/gestor/pedidos/${p.id_pedido}/imprimir`} target="_blank"
                className="inline-flex min-h-11 items-center rounded-control bg-surface px-4 py-2 text-sm font-extrabold hover:bg-black/10 md:min-h-0">
                <Icon name="printer" className="mr-1 h-4 w-4" />Imprimir pedido
              </Link>
              {p.cliente_avisado === false && !aviso && (
                <button type="button" disabled={avisoDireto.enviando} onClick={() => avisoDireto.avisar(p.id_pedido)}
                  className="min-h-11 rounded-control bg-green-600 px-4 py-2 text-sm font-extrabold text-white hover:brightness-110 disabled:opacity-50 md:min-h-0">
                  {avisoDireto.enviando ? 'Abrindo...' : 'Avisar no WhatsApp'}
                </button>
              )}
            </div>
            {avisoDireto.erro && <FormError message={avisoDireto.erro} />}
            {aviso && <AvisarClientePrompt idPedido={p.id_pedido} titulo={aviso} onAvisado={aposAvisar} onFechar={() => setAviso('')} />}

            <OrderTimeline pedido={p} />

            <div className="my-4 grid gap-3 text-sm sm:grid-cols-2">
              {p.endereco_entrega && (
                <div className="rounded-card bg-surface p-3">
                  <p className="font-extrabold">Endereço de entrega</p>
                  <p>{p.endereco_entrega.logradouro}, {p.endereco_entrega.numero}{p.endereco_entrega.complemento ? ` – ${p.endereco_entrega.complemento}` : ''}</p>
                  <p className="text-muted">{p.endereco_entrega.bairro} · {p.endereco_entrega.cidade}/{p.endereco_entrega.estado} · {p.endereco_entrega.cep}</p>
                  {p.endereco_entrega.referencia && <p className="text-muted">Ref.: {p.endereco_entrega.referencia}</p>}
                </div>
              )}
              <div className="rounded-card bg-surface p-3">
                <p className="font-extrabold">Entrega</p>
                <p>Data desejada: {formatDateOnly(p.data_entrega_desejada)}</p>
                {p.data_entrega && <p>Entregue em {formatDateTime(p.data_entrega)}</p>}
                {p.observacao && <p className="text-muted">Obs. do cliente: {p.observacao}</p>}
              </div>
            </div>

            <div className="overflow-x-auto rounded-card border border-black/10">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="bg-surface text-muted">
                  <tr><th className="p-3 font-medium">Produto</th><th className="font-medium">SKU</th><th className="pr-3 text-right font-medium">Qtd.</th></tr>
                </thead>
                <tbody className="[&>tr]:border-t [&>tr]:border-black/10">
                  {p.itens.map((item) => (
                    <tr key={item.id_produto}>
                      <td className="flex items-center gap-3 p-3">
                        <img src={imageUrl(item.imagem_url)} alt="" className="h-10 w-10 rounded-lg object-contain foto-produto" />
                        <span>{item.nome}</span>
                      </td>
                      <td className="text-muted">{item.sku}</td>
                      <td className="pr-3 text-right font-medium">{item.quantidade}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-black/10 font-extrabold">
                    <td className="p-3" colSpan={2}>Total de unidades</td>
                    <td className="pr-3 text-right text-brand">{p.total_itens}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <FormError message={actionError} />
            {p.proximo_status && (
              <div className="mt-5 rounded-card border border-black/10 p-4">
                <TextAreaField label="Observação para o histórico (opcional)" rows={2} maxLength={500} value={observacao}
                  onChange={(e) => setObservacao(e.target.value)} />
                <Button variant="primary" className="mt-3" disabled={busy} onClick={() => advance(p)}>
                  Marcar como “{p.proximo_status}”
                </Button>
              </div>
            )}
            {CANCELAVEIS.includes(p.status) && (
              !cancelOpen ? (
                <Button variant="ghost" className="mt-3" onClick={() => setCancelOpen(true)}>Cancelar pedido</Button>
              ) : (
                <div className="mt-3 rounded-card bg-accent/5 p-4">
                  <TextAreaField label="Motivo do cancelamento" mandatory rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                  <p className="mt-1 text-xs text-muted">O estoque dos itens volta automaticamente.</p>
                  <div className="mt-3 flex gap-2">
                    <Button disabled={busy} onClick={() => cancel(p)}>Confirmar cancelamento</Button>
                    <Button variant="ghost" onClick={() => setCancelOpen(false)}>Voltar</Button>
                  </div>
                </div>
              )
            )}
          </>
        );
      })()}
    </Modal>
  );
}
