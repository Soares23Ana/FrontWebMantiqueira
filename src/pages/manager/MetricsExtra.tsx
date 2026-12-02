import type { ReactNode } from 'react';
import { api } from '../../api/client';
import type { ApiError } from '../../api/client';
import OrdersChart from '../../components/manager/OrdersChart';
import { ErrorState, Loading } from '../../components/State';
import { useApi } from '../../hooks/useApi';
import { plural } from '../../utils/plural';

interface Funil {
  etapas: { etapa: string; sessoes: number; taxa_da_anterior: number | null }[];
}
interface PorDia {
  dias: { data: string; total: number; cancelados: number }[];
}
interface Ciclo {
  etapas: { de: string; para: string; pedidos: number; media_minutos: number | null }[];
}
interface Vistos {
  produtos: { id_produto: number; sku: string | null; nome: string | null; visualizacoes: number; sessoes: number }[];
}
interface Cliques {
  banners: { id_banner: number; titulo: string | null; cliques: number; sessoes: number }[];
  campanhas: { id_campanha: number; titulo: string | null; cliques: number; sessoes: number }[];
}
interface Periodo { de: string; ate: string }

const ETAPA: Record<string, string> = {
  produto_visto: 'Viu um produto',
  carrinho_adicionar: 'Adicionou ao carrinho',
  checkout_iniciado: 'Abriu o checkout',
  pedido_concluido: 'Concluiu o pedido',
};

export const CARD = 'min-w-0 rounded-card border border-black/10 bg-white p-5';
export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString('pt-BR');
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** Estado vazio igual em todos os blocos de Métricas. */
export function SemDados({ className = '' }: { className?: string }) {
  return <p className={`py-6 text-center text-sm text-muted ${className}`}>Sem dados no período.</p>;
}

/** Nome longo cortado com "…" e o nome inteiro na dica. */
export function NomeCortado({ nome, className = '' }: { nome: string; className?: string }) {
  return <span className={`min-w-0 flex-1 truncate ${className}`} title={nome}>{nome}</span>;
}

/** Moldura de um bloco: título, carregando, erro e vazio padronizados. */
export function Bloco({ titulo, carregando, erro, onTentar, vazio, children, className = '' }: {
  titulo: string; carregando: boolean; erro: ApiError | null; onTentar: () => void; vazio: boolean; children: ReactNode; className?: string;
}) {
  return (
    <section className={`${CARD} ${className}`}>
      <h3 className="mb-3 font-extrabold">{titulo}</h3>
      {carregando ? <Loading className="py-6" />
        : erro ? <ErrorState error={erro} onRetry={onTentar} className="py-6" />
        : vazio ? <SemDados /> : children}
    </section>
  );
}

function duracao(min: number | null) {
  if (min === null) return '—';
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (h < 48) return `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
  return `${(h / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`;
}

export function FunilCompra({ de, ate }: Periodo) {
  const funil = useApi(() => api.get<Funil>('/metricas/funil', { de, ate }), [de, ate]);
  const etapas = funil.data?.etapas ?? [];
  const maxFunil = Math.max(1, ...etapas.map((e) => e.sessoes));
  return (
    <Bloco titulo="Funil de compra" carregando={funil.loading && !funil.data} erro={funil.error} onTentar={funil.reload} vazio={etapas.every((e) => !e.sessoes)} className="lg:col-span-2">
      <ol className="grid gap-3 text-sm">
        {etapas.map((e) => (
          <li key={e.etapa}>
            <div className="flex justify-between gap-2">
              <span className="min-w-0 truncate">{ETAPA[e.etapa] ?? e.etapa}</span>
              <span className="shrink-0"><b>{num(e.sessoes)}</b>{e.taxa_da_anterior !== null && <span className="ml-2 text-muted">{pct(e.taxa_da_anterior)}</span>}</span>
            </div>
            <div className="mt-1 h-3 rounded-full bg-surface"><div className="h-3 rounded-full bg-brand" style={{ width: `${(e.sessoes / maxFunil) * 100}%` }} /></div>
          </li>
        ))}
      </ol>
    </Bloco>
  );
}

export function PedidosPorDia({ de, ate }: Periodo) {
  const porDia = useApi(() => api.get<PorDia>('/metricas/pedidos-por-dia', { de, ate }), [de, ate]);
  const dias = porDia.data?.dias ?? [];
  return (
    <Bloco titulo="Pedidos por dia" carregando={porDia.loading && !porDia.data} erro={porDia.error} onTentar={porDia.reload}
      vazio={dias.every((d) => !d.total)} className="lg:col-span-2">
      <OrdersChart dias={dias} />
    </Bloco>
  );
}

export function CicloPedido({ de, ate }: Periodo) {
  const ciclo = useApi(() => api.get<Ciclo>('/metricas/ciclo-pedido', { de, ate }), [de, ate]);
  const etapas = ciclo.data?.etapas ?? [];
  return (
    <Bloco titulo="Tempo do pedido em cada etapa" carregando={ciclo.loading && !ciclo.data} erro={ciclo.error} onTentar={ciclo.reload} vazio={etapas.length === 0}>
      <ul className="grid gap-2 text-sm">
        {etapas.map((e) => (
          <li key={e.de} className="flex items-center gap-3 rounded-box bg-surface p-3">
            <span className="min-w-0 flex-1">{e.de} → <b>{e.para}</b><span className="block text-xs text-muted">{plural(e.pedidos, 'pedido', 'pedidos')}</span></span>
            <span className="shrink-0 text-lg font-extrabold text-brand">{duracao(e.media_minutos)}</span>
          </li>
        ))}
      </ul>
    </Bloco>
  );
}

export function MaisVistos({ de, ate }: Periodo) {
  const vistos = useApi(() => api.get<Vistos>('/metricas/produtos-vistos', { de, ate, limite: 10 }), [de, ate]);
  const produtos = vistos.data?.produtos ?? [];
  return (
    <Bloco titulo="Produtos mais vistos" carregando={vistos.loading && !vistos.data} erro={vistos.error} onTentar={vistos.reload} vazio={produtos.length === 0}>
      <ol className="grid gap-1 text-sm">
        {produtos.map((p, i) => (
          <li key={p.id_produto} className="flex items-center gap-2 rounded-lg px-2 py-1.5 odd:bg-surface">
            <span className="w-5 shrink-0 text-muted">{i + 1}.</span>
            <NomeCortado nome={p.nome ?? `Produto removido (#${p.id_produto})`} />
            <span className="shrink-0 text-xs text-muted">{plural(p.sessoes, 'sessão', 'sessões')}</span>
            <b className="shrink-0">{num(p.visualizacoes)}</b>
          </li>
        ))}
      </ol>
    </Bloco>
  );
}

export function CliquesBannersCampanhas({ de, ate }: Periodo) {
  const cliques = useApi(() => api.get<Cliques>('/metricas/banners-campanhas', { de, ate }), [de, ate]);
  const banners = cliques.data?.banners ?? [];
  const campanhas = cliques.data?.campanhas ?? [];
  const linha = (chave: string, tipo: 'Banner' | 'Campanha', titulo: string, sessoes: number, total: number) => (
    <li key={chave} className="flex items-center gap-2 rounded-lg px-2 py-1.5 odd:bg-surface">
      <span className={`shrink-0 rounded-pill px-2 text-xs ${tipo === 'Banner' ? 'bg-brand/10 text-brand' : 'bg-accent/10 text-accent'}`}>{tipo}</span>
      <NomeCortado nome={titulo} />
      <span className="shrink-0 text-xs text-muted">{plural(sessoes, 'sessão', 'sessões')}</span>
      <b className="shrink-0">{num(total)}</b>
    </li>
  );
  return (
    <Bloco titulo="Cliques em banners e campanhas" carregando={cliques.loading && !cliques.data} erro={cliques.error} onTentar={cliques.reload}
      vazio={banners.length + campanhas.length === 0}>
      <ul className="grid gap-1 text-sm">
        {banners.map((b) => linha(`b${b.id_banner}`, 'Banner', b.titulo ?? 'Banner excluído', b.sessoes, b.cliques))}
        {campanhas.map((c) => linha(`c${c.id_campanha}`, 'Campanha', c.titulo ?? 'Campanha excluída', c.sessoes, c.cliques))}
      </ul>
    </Bloco>
  );
}
