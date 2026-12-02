import { useState } from 'react';
import { api, errorMessage, fetchAllPages } from '../../api/client';
import { MenuAcoes } from '../../components/manager/ManagerFilterBar';
import Pagination from '../../components/manager/Pagination';
import SectionHeader from '../../components/manager/SectionHeader';
import StatCard from '../../components/StatCard';
import { ErrorState, Loading } from '../../components/State';
import { useToast } from '../../context/ToastContext';
import { useApi } from '../../hooks/useApi';
import { downloadCsv } from '../../utils/csv';
import { formatDate, formatDateOnly, formatDateTime, formatPhone } from '../../utils/format';
import { periodoAnterior, variacao } from '../../utils/metricas';
import { ATALHOS_PERIODO, ROTULO_PERIODO, intervaloDoAtalho } from '../../utils/periodo';
import type { AtalhoPeriodo } from '../../utils/periodo';
import { plural } from '../../utils/plural';
import { linkWhatsApp, telefoneWhats } from '../../utils/whatsapp';
import type { Paginacao, ProdutosParados, StatusPedido } from '../../types';
import { Bloco, CARD, CicloPedido, CliquesBannersCampanhas, FunilCompra, MaisVistos, NomeCortado, PedidosPorDia, SemDados, num } from './MetricsExtra';

interface Resumo {
  periodo: { de: string; ate: string };
  pedidos: { total: number; por_status: Record<StatusPedido, number> };
  unidades_pedidas: number;
  clientes_que_compraram: number;
  /** Sessões únicas no período (evento "visita"). */
  visitantes?: { total_sessoes: number; media_diaria: number };
  eventos: Record<string, number>;
}
interface Buscas {
  mais_buscadas: { termo: string; total: number; sem_resultado: number }[];
  sem_resultado: { termo: string; total: number; ultima_vez: string }[];
}
interface MaisPedidos {
  produtos: { id_produto: number; sku: string; nome: string; unidades: number; pedidos: number }[];
}
type ClienteInativo = { id_usuario: number; nome_exibicao: string; cnpj: string | null; email: string; telefone: string | null; ultimo_pedido_em: string | null; total_pedidos: number };
interface Inativos {
  dias: number;
  clientes: ClienteInativo[];
  paginacao: Paginacao;
}
type ProdutoParado = ProdutosParados['produtos'][number];

const EVENTOS: Record<string, string> = {
  visita: 'Visitas', busca: 'Buscas', busca_sem_resultado: 'Buscas sem resultado', produto_visto: 'Produtos vistos', carrinho_adicionar: 'Adições ao carrinho',
  checkout_iniciado: 'Checkouts iniciados', pedido_concluido: 'Pedidos concluídos', banner_clique: 'Cliques em banner', campanha_clique: 'Cliques em campanha',
};

/**
 * "▲ 12% vs. período anterior", em verde quando é bom e em vermelho quando é ruim (com texto, não só cor).
 * As datas e o valor do período anterior ficam na dica (e no texto para leitores de tela).
 */
export function Comparacao({ atual, anterior, menorEhMelhor = false, periodo }: {
  atual: number | undefined; anterior: number | undefined; menorEhMelhor?: boolean; periodo?: { de: string; ate: string };
}) {
  if (atual === undefined || anterior === undefined) return null;
  const v = variacao(atual, anterior);
  const bom = v.tipo === 'subiu' ? !menorEhMelhor : v.tipo === 'caiu' ? menorEhMelhor : null;
  const cor = bom === null ? 'text-muted' : bom ? 'text-green-700' : 'text-accent';
  const leitura = v.tipo === 'igual' ? 'igual ao período anterior'
    : v.tipo === 'novo' ? 'no período anterior era 0'
    : `${v.tipo === 'subiu' ? 'subiu' : 'caiu'} ${Math.abs(v.pct)}% em relação ao período anterior (${num(anterior)})`;
  const dica = `Período anterior${periodo ? `: ${formatDateOnly(periodo.de)} a ${formatDateOnly(periodo.ate)}` : ''} · ${num(anterior)}`;
  return (
    <p className={`mt-1 text-xs font-extrabold ${cor}`} title={dica}>
      <span aria-hidden="true">{v.texto}</span>
      <span className="sr-only">{leitura}. {dica}</span>
      <span aria-hidden="true" className="font-medium text-muted"> vs. período anterior</span>
    </p>
  );
}

const CHIP = 'min-h-11 rounded-pill px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand md:min-h-9';
const CAMPO_DATA = 'min-h-11 rounded-control border border-black/10 bg-white px-3 py-2 text-sm text-ink md:min-h-0';

// Métricas de uso (sem dinheiro). Ordem: indicadores, funil, pedidos por dia, o que pede ação,
// mais pedidos e mais vistos, e por fim banners/campanhas e a operação.
export default function Metrics() {
  const toast = useToast();
  const [atalho, setAtalho] = useState<AtalhoPeriodo>('30d');
  const [personalizado, setPersonalizado] = useState(() => intervaloDoAtalho('30d'));
  const { de, ate } = atalho === 'personalizado' ? personalizado : intervaloDoAtalho(atalho);
  const periodo = { de, ate };
  const anterior = periodoAnterior(de, ate);
  const [diasInativos, setDiasInativos] = useState(60);
  const [diasParados, setDiasParados] = useState(30);

  const resumo = useApi(() => api.get<Resumo>('/metricas/resumo', periodo), [de, ate]);
  // Mesmo número de dias, logo antes do período escolhido: base da comparação nos indicadores.
  const resumoAnterior = useApi(() => api.get<Resumo>('/metricas/resumo', anterior), [anterior.de, anterior.ate]);
  const buscas = useApi(() => api.get<Buscas>('/metricas/buscas', { ...periodo, limite: 10 }), [de, ate]);
  const top = useApi(() => api.get<MaisPedidos>('/metricas/produtos-mais-pedidos', { ...periodo, limite: 10 }), [de, ate]);

  const max = Math.max(1, ...(top.data?.produtos.map((p) => p.unidades) ?? [1]));
  const r = resumo.data;
  const a = resumoAnterior.data;
  const sufixo = `${de}_a_${ate}`;

  // Um só menu "Exportar" com as quatro listas que servem para agir (CSV com ";" para abrir certo no Excel).
  const exportar = (fn: () => Promise<void> | void) => async () => {
    try { await fn(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const itensExportar = [
    { rotulo: 'Clientes sem comprar', onSelect: exportar(async () => downloadCsv(`clientes-sem-comprar_${diasInativos}-dias.csv`,
      ['Cliente', 'CNPJ', 'E-mail', 'Telefone', 'Último pedido', 'Pedidos'],
      (await fetchAllPages<ClienteInativo>('/metricas/clientes-inativos', 'clientes', { dias: diasInativos }))
        .map((c) => [c.nome_exibicao, c.cnpj ?? '', c.email, formatPhone(c.telefone), c.ultimo_pedido_em ? formatDate(c.ultimo_pedido_em) : 'Nunca comprou', c.total_pedidos]))) },
    { rotulo: 'Produtos parados', onSelect: exportar(async () => downloadCsv(`produtos-parados_${diasParados}-dias.csv`,
      ['SKU', 'Produto', 'Marca', 'Estoque', 'Último pedido'],
      (await fetchAllPages<ProdutoParado>('/metricas/produtos-parados', 'produtos', { dias: diasParados }))
        .map((p) => [p.sku, p.nome, p.marca ?? '', p.estoque ?? '', p.ultimo_pedido_em ? formatDate(p.ultimo_pedido_em) : 'Nunca pedido']))) },
    { rotulo: 'Buscas sem resultado', onSelect: exportar(() => downloadCsv(`buscas-sem-resultado_${sufixo}.csv`, ['Termo', 'Vezes', 'Última vez'],
      (buscas.data?.sem_resultado ?? []).map((b) => [b.termo, b.total, formatDateTime(b.ultima_vez)]))) },
    { rotulo: 'Produtos mais pedidos', onSelect: exportar(() => downloadCsv(`produtos-mais-pedidos_${sufixo}.csv`, ['SKU', 'Produto', 'Unidades', 'Pedidos'],
      (top.data?.produtos ?? []).map((p) => [p.sku, p.nome, p.unidades, p.pedidos]))) },
  ];

  return (
    <>
      <SectionHeader title="Métricas">
        <MenuAcoes rotulo="Exportar" icone="download" itens={itensExportar} />
      </SectionHeader>

      <div className="mb-5 flex flex-wrap items-end gap-2">
        <div role="radiogroup" aria-label="Período" className="flex flex-wrap gap-2">
          {ATALHOS_PERIODO.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={atalho === x} onClick={() => setAtalho(x)}
              className={`${CHIP} ${atalho === x ? 'bg-brand text-white' : 'bg-white text-ink ring-1 ring-inset ring-black/10 hover:bg-surface'}`}>
              {ROTULO_PERIODO[x]}
            </button>
          ))}
        </div>
        {atalho === 'personalizado' && (
          <div className="flex flex-wrap gap-2">
            <label className="grid gap-1 text-xs text-muted">De
              <input type="date" value={personalizado.de} max={personalizado.ate} className={CAMPO_DATA}
                onChange={(e) => e.target.value && setPersonalizado((p) => ({ ...p, de: e.target.value }))} />
            </label>
            <label className="grid gap-1 text-xs text-muted">Até
              <input type="date" value={personalizado.ate} min={personalizado.de} className={CAMPO_DATA}
                onChange={(e) => e.target.value && setPersonalizado((p) => ({ ...p, ate: e.target.value }))} />
            </label>
          </div>
        )}
      </div>

      {/* 1. Indicadores com variação */}
      {resumo.error ? <ErrorState error={resumo.error} onRetry={resumo.reload} className="py-6" /> : (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Visitantes (sessões)" value={r ? num(r.visitantes?.total_sessoes) : '…'} icon="users"
            extra={<Comparacao atual={r?.visitantes?.total_sessoes} anterior={a?.visitantes?.total_sessoes} periodo={anterior} />}
            hint={r?.visitantes ? `média de ${num(r.visitantes.media_diaria)} por dia` : undefined} />
          <StatCard label="Pedidos no período" value={r ? num(r.pedidos.total) : '…'} icon="orders"
            extra={<Comparacao atual={r?.pedidos.total} anterior={a?.pedidos.total} periodo={anterior} />}
            hint={r ? plural(r.pedidos.por_status.Cancelado ?? 0, 'cancelado', 'cancelados') : undefined} />
          <StatCard label="Unidades pedidas" value={r ? num(r.unidades_pedidas) : '…'} icon="box" hint="Sem cancelados"
            extra={<Comparacao atual={r?.unidades_pedidas} anterior={a?.unidades_pedidas} periodo={anterior} />} />
          <StatCard label="Clientes que compraram" value={r ? num(r.clientes_que_compraram) : '…'} icon="users"
            extra={<Comparacao atual={r?.clientes_que_compraram} anterior={a?.clientes_que_compraram} periodo={anterior} />} />
          <StatCard label="Buscas sem resultado" value={r ? num(r.eventos.busca_sem_resultado) : '…'} icon="search" highlight
            extra={<Comparacao atual={r?.eventos.busca_sem_resultado ?? undefined} anterior={a ? a.eventos.busca_sem_resultado ?? 0 : undefined} menorEhMelhor periodo={anterior} />}
            hint={r ? `de ${plural(r.eventos.busca ?? 0, 'busca', 'buscas')}` : undefined} />
        </div>
      )}
      {r && (
        <details className="group mb-6 rounded-card border border-black/10 bg-white">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-5 py-3 font-extrabold">
            Navegação na loja <span aria-hidden="true" className="text-muted transition group-open:rotate-180">⌄</span>
          </summary>
          <dl className="grid grid-cols-2 gap-2 px-5 pb-5 text-sm sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(EVENTOS).map(([k, label]) => (
              <div key={k} className="min-w-0 rounded-box bg-surface p-3">
                <dt className="truncate text-xs text-muted" title={label}>{label}</dt>
                <dd className="text-xl font-extrabold text-brand">{num(r.eventos[k])}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        {/* 2 e 3. Funil e pedidos por dia */}
        <FunilCompra de={de} ate={ate} />
        <PedidosPorDia de={de} ate={ate} />

        {/* 4. O que pede ação */}
        <h2 className="mt-2 text-lg font-extrabold lg:col-span-2">Precisa de ação</h2>
        <div className="lg:col-span-2"><InactiveCustomers dias={diasInativos} onDias={setDiasInativos} /></div>
        <div className="lg:col-span-2"><StaleProducts dias={diasParados} onDias={setDiasParados} /></div>
        <Bloco titulo="Buscas sem resultado" carregando={buscas.loading && !buscas.data} erro={buscas.error} onTentar={buscas.reload}
          vazio={!buscas.data?.sem_resultado.length}>
          <ul className="grid gap-1 text-sm">
            {buscas.data?.sem_resultado.map((b) => (
              <li key={b.termo} className="flex items-center gap-2 rounded-lg px-2 py-1.5 odd:bg-surface">
                <NomeCortado nome={b.termo} className="font-medium" />
                <span className="shrink-0 text-xs text-muted">{formatDateTime(b.ultima_vez)}</span>
                <b className="shrink-0">{num(b.total)}</b>
              </li>
            ))}
          </ul>
        </Bloco>
        <Bloco titulo="Termos mais buscados" carregando={buscas.loading && !buscas.data} erro={buscas.error} onTentar={buscas.reload}
          vazio={!buscas.data?.mais_buscadas.length}>
          <ol className="grid gap-1 text-sm">
            {buscas.data?.mais_buscadas.map((b, i) => (
              <li key={b.termo} className="flex items-center gap-2 rounded-lg px-2 py-1.5 odd:bg-surface">
                <span className="w-5 shrink-0 text-muted">{i + 1}.</span>
                <NomeCortado nome={b.termo} className="font-medium" />
                {b.sem_resultado > 0 && <span className="shrink-0 rounded-pill bg-accent/10 px-2 text-xs text-accent">{num(b.sem_resultado)} sem resultado</span>}
                <b className="shrink-0">{num(b.total)}</b>
              </li>
            ))}
          </ol>
        </Bloco>

        {/* 5. Mais pedidos e mais vistos */}
        <Bloco titulo="Produtos mais pedidos (unidades)" carregando={top.loading && !top.data} erro={top.error} onTentar={top.reload} vazio={!top.data?.produtos.length}>
          <ul className="grid gap-2 text-sm">
            {top.data?.produtos.map((p) => (
              <li key={p.id_produto}>
                <div className="flex justify-between gap-2"><NomeCortado nome={p.nome} /><b className="shrink-0">{num(p.unidades)}</b></div>
                <div className="mt-1 h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-brand" style={{ width: `${(p.unidades / max) * 100}%` }} /></div>
                <p className="text-xs text-muted">{plural(p.pedidos, 'pedido', 'pedidos')}</p>
              </li>
            ))}
          </ul>
        </Bloco>
        <MaisVistos de={de} ate={ate} />

        {/* 6. Banners e campanhas (e o tempo do pedido em cada etapa, da operação) */}
        <CliquesBannersCampanhas de={de} ate={ate} />
        <CicloPedido de={de} ate={ate} />
      </div>
    </>
  );
}

const mensagemSaudade = (nome: string) =>
  `Olá, ${nome}! Sentimos sua falta na Mantiqueira Distribuidora. Precisa repor algum produto? Seu pedido pode ser feito pelo site a qualquer hora, e nossa equipe está à disposição por aqui.`;

const SELECT_DIAS = 'min-h-11 rounded-control border border-black/10 bg-white px-3 py-1.5 md:min-h-0';

function InactiveCustomers({ dias, onDias }: { dias: number; onDias: (d: number) => void }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { data, loading, error, reload } = useApi(
    () => api.get<Inativos>('/metricas/clientes-inativos', { dias, pagina: page, limite: pageSize }),
    [dias, page, pageSize],
  );
  return (
    <section className={`${CARD} overflow-hidden p-0`}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h3 className="font-extrabold">Clientes sem comprar</h3>
        <label className="flex items-center gap-2 text-sm">Há mais de
          <select value={dias} onChange={(e) => { onDias(Number(e.target.value)); setPage(1); }} className={SELECT_DIAS}>
            {[15, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} dias</option>)}
          </select>
        </label>
      </div>
      {loading && !data && <Loading className="py-6" />}
      {error && <ErrorState error={error} onRetry={reload} className="py-6" />}
      {data && (
        <>
          {data.clientes.length === 0 ? <SemDados /> : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-surface text-muted"><tr><th className="px-4 py-2 font-medium">Cliente</th><th className="font-medium">Contato</th><th className="font-medium">Último pedido</th><th className="px-4 text-right font-medium">Pedidos</th><th className="px-4 font-medium"><span className="sr-only">WhatsApp</span></th></tr></thead>
                <tbody className="[&>tr]:border-t [&>tr]:border-black/10">
                  {data.clientes.map((c) => {
                    const fone = telefoneWhats(c.telefone);
                    return (
                      <tr key={c.id_usuario}>
                        <td className="max-w-64 px-4 py-2"><b className="block truncate" title={c.nome_exibicao}>{c.nome_exibicao}</b><span className="block text-muted">{c.cnpj}</span></td>
                        <td>{c.email}<span className="block text-muted">{formatPhone(c.telefone)}</span></td>
                        <td>{c.ultimo_pedido_em ? formatDate(c.ultimo_pedido_em) : <span className="text-muted">Nunca comprou</span>}</td>
                        <td className="px-4 text-right">{num(c.total_pedidos)}</td>
                        <td className="px-4 py-2 text-right">
                          {fone ? (
                            <a href={linkWhatsApp(fone, mensagemSaudade(c.nome_exibicao))} target="_blank" rel="noopener noreferrer"
                              aria-label={`Chamar ${c.nome_exibicao} no WhatsApp`}
                              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-control bg-green-600 px-3 py-1.5 text-xs font-extrabold text-white hover:brightness-110 md:min-h-0">
                              WhatsApp
                            </a>
                          ) : <span className="text-xs text-muted">Sem telefone</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data.paginacao.total > 0 && <Pagination page={page} pageSize={pageSize} total={data.paginacao.total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}
        </>
      )}
    </section>
  );
}

// Produtos ativos que ninguém pediu nos últimos N dias (candidatos a campanha ou a sair do catálogo).
function StaleProducts({ dias, onDias }: { dias: number; onDias: (d: number) => void }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { data, loading, error, reload } = useApi(
    () => api.get<ProdutosParados>('/metricas/produtos-parados', { dias, pagina: page, limite: pageSize }),
    [dias, page, pageSize],
  );
  const temEstoque = !!data?.produtos.some((p) => p.estoque !== undefined);
  return (
    <section className={`${CARD} overflow-hidden p-0`}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h3 className="font-extrabold">Produtos parados</h3>
        <label className="flex items-center gap-2 text-sm">Sem pedido há
          <select value={dias} onChange={(e) => { onDias(Number(e.target.value)); setPage(1); }} className={SELECT_DIAS}>
            {[30, 60, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}
          </select>
        </label>
      </div>
      {loading && !data && <Loading className="py-6" />}
      {error && <ErrorState error={error} onRetry={reload} className="py-6" />}
      {data && (
        <>
          {data.produtos.length === 0 ? <SemDados /> : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-surface text-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">Produto</th>
                    <th className="font-medium">Marca</th>
                    {temEstoque && <th className="px-4 text-right font-medium">Estoque</th>}
                    <th className="px-4 font-medium">Último pedido</th>
                  </tr>
                </thead>
                <tbody className="[&>tr]:border-t [&>tr]:border-black/10">
                  {data.produtos.map((p) => (
                    <tr key={p.id_produto}>
                      <td className="max-w-72 px-4 py-2"><b className="block truncate" title={p.nome}>{p.nome}</b><span className="block text-muted">SKU {p.sku}</span></td>
                      <td>{p.marca ?? '—'}</td>
                      {temEstoque && <td className="px-4 text-right">{p.estoque === undefined || p.estoque === null ? '—' : num(p.estoque)}</td>}
                      <td className="px-4">{p.ultimo_pedido_em ? formatDate(p.ultimo_pedido_em) : <span className="text-muted">Nunca pedido</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.paginacao.total > 0 && <Pagination page={page} pageSize={pageSize} total={data.paginacao.total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}
        </>
      )}
    </section>
  );
}
