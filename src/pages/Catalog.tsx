import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import Icon from '../components/Icon';
import ProductGrid from '../components/ProductGrid';
import { ErrorState, Loading } from '../components/State';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useApi } from '../hooks/useApi';
import { useDesktop } from '../hooks/useMediaQuery';
import type { Filtros, Paginacao, Produto } from '../types';

const ORDENS = [
  { value: '', label: 'Padrão' },
  { value: 'relevancia', label: 'Mais relevantes' },
  { value: 'nome', label: 'Nome (A–Z)' },
  { value: 'nome_desc', label: 'Nome (Z–A)' },
  { value: 'recentes', label: 'Mais recentes' },
  { value: 'mais_pedidos', label: 'Mais pedidos' },
  // Só para cliente logado: o histórico de compras é da conta.
  { value: 'meus_mais_pedidos', label: 'Meus mais pedidos', soCliente: true },
];

const DISPONIBILIDADES = [
  { value: '', label: 'Todos' },
  { value: 'em_estoque', label: 'Em estoque' },
  { value: 'disponivel', label: 'Disponível' },
  { value: 'ultimas_unidades', label: 'Últimas unidades' },
  { value: 'indisponivel', label: 'Indisponível' },
] as const;

const LIMITE = 24;

// Vitrine com busca, filtros, ordenação e paginação. Todo o estado fica na URL:
// dá para compartilhar o link e o botão "voltar" do navegador funciona.
export default function Catalog() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { categorias, campanhas } = useStore();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  // No celular os filtros abrem numa gaveta que sobe do rodapé; do md em diante ficam na coluna, como sempre.
  const desktop = useDesktop();
  const gaveta = filtersOpen && !desktop;
  const isCliente = user?.tipo === 'cliente';

  const busca = params.get('busca') ?? '';
  const marca = params.get('marca') ?? '';
  const disponibilidade = params.get('disponibilidade') ?? '';
  // "Já comprei" e "Meus mais pedidos" só valem para cliente logado; para os outros, o endereço é ignorado.
  const jaComprei = isCliente && params.get('ja_comprei') === 'true';
  const ordenarUrl = params.get('ordenar') ?? '';
  const ordenar = ordenarUrl === 'meus_mais_pedidos' && !isCliente ? '' : ordenarUrl;
  const campanha = params.get('campanha') ?? '';
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);
  const slugCategoria = slug ?? params.get('categoria') ?? '';
  // Categorias têm 2 níveis. Um endereço /categoria/<subcategoria> (vindo da busca, por exemplo) vira
  // categoria principal + subcategoria, que é o que a API espera nos filtros.
  const principalDaSub = categorias.find((c) => c.subcategorias?.some((s) => s.slug === slugCategoria));
  const categoria = principalDaSub?.slug ?? slugCategoria;
  const subcategoria = principalDaSub ? slugCategoria : params.get('subcategoria') ?? '';
  const categoriaAtual = categorias.find((c) => c.slug === categoria);
  const subcategoriaAtual = categoriaAtual?.subcategorias?.find((s) => s.slug === subcategoria);
  const campanhaAtual = campanhas.find((c) => c.slug === campanha);

  const query = { busca, categoria, subcategoria, marca, disponibilidade, campanha, ordenar, ja_comprei: jaComprei ? 'true' : '' };
  const lista = useApi(
    () => api.get<{ produtos: Produto[]; paginacao: Paginacao }>('/produtos', { ...query, pagina, limite: LIMITE }),
    [busca, categoria, subcategoria, marca, disponibilidade, campanha, ordenar, jaComprei, pagina, user?.id],
  );
  const filtros = useApi(() => api.get<Filtros>('/produtos/filtros', query), [busca, categoria, subcategoria, marca, disponibilidade, campanha, jaComprei]);

  // Gaveta aberta: a página de trás não rola, e o ESC fecha.
  useEffect(() => {
    if (!gaveta) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFiltersOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener('keydown', onKey);
    };
  }, [gaveta]);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('pagina' in changes)) next.delete('pagina');
    setParams(next);
  };

  // Trocar de categoria muda a rota (/categoria/:slug) mantendo os outros filtros.
  const setCategoria = (s: string) => {
    const next = new URLSearchParams(params);
    next.delete('pagina');
    next.delete('categoria');
    next.delete('subcategoria');
    const qs = next.toString();
    navigate(`${s ? `/categoria/${s}` : '/produtos'}${qs ? `?${qs}` : ''}`);
  };

  const toggleMarca = (s: string) => {
    const set = new Set(marca.split(',').filter(Boolean));
    if (set.has(s)) set.delete(s);
    else set.add(s);
    update({ marca: [...set].join(',') });
  };

  const goToPage = (p: number) => {
    update({ pagina: p > 1 ? String(p) : '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const title = busca ? `Resultados para “${busca}”`
    : campanhaAtual ? campanhaAtual.titulo
    : subcategoriaAtual?.nome ?? categoriaAtual?.nome ?? (categoria ? 'Categoria' : 'Todos os produtos');
  const total = lista.data?.paginacao.total;
  const hasFilters = !!(marca || disponibilidade || busca || subcategoria || campanha || jaComprei);
  // Limpar mantém a ordenação escolhida.
  const limparFiltros = () => setParams(new URLSearchParams(ordenar ? { ordenar } : {}));
  const nFiltros = (marca ? marca.split(',').filter(Boolean).length : 0) + (disponibilidade ? 1 : 0) + (subcategoria ? 1 : 0) + (campanha ? 1 : 0) + (jaComprei ? 1 : 0);
  // Categorias vêm em árvore; a contagem dos filtros considera os outros filtros ativos.
  const arvore = filtros.data?.categorias ?? categorias.map((c) => ({
    ...c, total: c.total_produtos ?? 0,
    subcategorias: c.subcategorias?.map((s) => ({ ...s, total: s.total_produtos ?? 0 })),
  }));

  const sidebar = (
    <div className="grid gap-6">
      <fieldset>
        <legend className="mb-2 font-extrabold">Categorias</legend>
        <ul className="grid gap-1">
          <li>
            <button onClick={() => setCategoria('')} className={`w-full rounded-lg px-3 py-2.5 text-left text-sm md:py-1.5 ${!categoria ? 'bg-brand text-white' : 'hover:bg-white'}`}>
              Todas
            </button>
          </li>
          {arvore.map((c) => (
            <li key={c.id_categoria}>
              <button onClick={() => setCategoria(c.slug)}
                className={`flex w-full justify-between rounded-lg px-3 py-2.5 text-left text-sm md:py-1.5 ${categoria === c.slug && !subcategoria ? 'bg-brand text-white' : 'hover:bg-white'}`}>
                <span>{c.nome}</span><span className="opacity-70">{c.total}</span>
              </button>
              {categoria === c.slug && c.subcategorias && c.subcategorias.length > 0 && (
                <ul className="ml-3 mt-1 grid gap-1 border-l border-black/10 pl-2">
                  {c.subcategorias.map((s) => (
                    <li key={s.id_categoria}>
                      <button onClick={() => update({ subcategoria: subcategoria === s.slug ? '' : s.slug })}
                        className={`flex w-full justify-between rounded-lg px-3 py-2 text-left text-sm md:py-1 ${subcategoria === s.slug ? 'bg-brand text-white' : 'hover:bg-white'}`}>
                        <span>{s.nome}</span><span className="opacity-70">{s.total}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </fieldset>
      {filtros.data && filtros.data.marcas.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-extrabold">Marcas</legend>
          <ul className="grid gap-1">
            {filtros.data.marcas.map((m) => (
              <li key={m.id_marca}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-white md:py-1.5">
                  <input type="checkbox" className="h-4 w-4 accent-brand" checked={marca.split(',').includes(m.slug)} onChange={() => toggleMarca(m.slug)} />
                  <span className="flex-1">{m.nome}</span><span className="text-muted">{m.total}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 font-extrabold">Disponibilidade</legend>
        <ul className="grid gap-1">
          {DISPONIBILIDADES.map((d) => (
            <li key={d.value}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-white md:py-1.5">
                <input type="radio" name="disponibilidade" className="h-4 w-4 accent-brand" checked={disponibilidade === d.value}
                  onChange={() => update({ disponibilidade: d.value })} />
                <span className="flex-1">{d.label}</span>
                {d.value && filtros.data && <span className="text-muted">{filtros.data.disponibilidade[d.value]}</span>}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <nav aria-label="Você está em" className="mb-3 text-sm text-muted">
        <Link to="/" className="hover:text-brand">Início</Link> / <Link to="/produtos" className="hover:text-brand">Produtos</Link>
        {categoriaAtual && <> / <span className="text-ink">{categoriaAtual.nome}</span></>}
        {subcategoriaAtual && <> / <span className="text-ink">{subcategoriaAtual.nome}</span></>}
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h1>
          {total !== undefined && <p className="text-muted">{total} {total === 1 ? 'produto encontrado' : 'produtos encontrados'}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <button onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} aria-controls="filtros-catalogo"
            className="min-h-11 rounded-control border border-black/10 bg-white px-4 py-2 text-sm font-medium md:min-h-0 lg:hidden">
            <Icon name="menu" className="mr-1 inline h-4 w-4 align-text-bottom" />
            {desktop ? 'Filtros' : `Filtrar${nFiltros ? ` (${nFiltros})` : ''}`}
          </button>
          {isCliente && (
            <button type="button" aria-pressed={jaComprei} onClick={() => update({ ja_comprei: jaComprei ? '' : 'true' })}
              className={`min-h-11 rounded-pill px-4 py-2 text-sm font-medium transition md:min-h-0 ${jaComprei ? 'bg-brand text-white' : 'border border-black/10 bg-white hover:border-brand'}`}>
              Já comprei
            </button>
          )}
          <label className="flex min-w-0 basis-full items-center gap-2 text-sm text-muted md:basis-auto md:flex-none">
            <span className="shrink-0">Ordenar por</span>
            <select value={ordenar} onChange={(e) => update({ ordenar: e.target.value })}
              className="min-h-11 min-w-0 flex-1 rounded-control border border-black/10 bg-white px-3 py-2 text-ink md:min-h-0 md:flex-none">
              {ORDENS.filter((o) => (o.value !== 'relevancia' || busca) && (!o.soCliente || isCliente)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {hasFilters && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          {busca && <Chip label={`Busca: ${busca}`} onRemove={() => update({ busca: '' })} />}
          {campanha && <Chip label={`Campanha: ${campanhaAtual?.titulo ?? campanha}`} onRemove={() => update({ campanha: '' })} />}
          {jaComprei && <Chip label="Já comprei" onRemove={() => update({ ja_comprei: '' })} />}
          {subcategoria && <Chip label={subcategoriaAtual?.nome ?? subcategoria} onRemove={() => update({ subcategoria: '' })} />}
          {marca.split(',').filter(Boolean).map((m) => (
            <Chip key={m} label={filtros.data?.marcas.find((x) => x.slug === m)?.nome ?? m} onRemove={() => toggleMarca(m)} />
          ))}
          {disponibilidade && <Chip label={DISPONIBILIDADES.find((d) => d.value === disponibilidade)?.label ?? disponibilidade} onRemove={() => update({ disponibilidade: '' })} />}
          <button onClick={limparFiltros} className="min-h-11 font-extrabold text-brand hover:underline md:min-h-0">Limpar filtros</button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        {desktop && <aside id="filtros-catalogo" className={`${filtersOpen ? 'block' : 'hidden'} rounded-card bg-surface lg:block`}>{sidebar}</aside>}
        <div>
          {lista.loading && <Loading />}
          {lista.error && <ErrorState error={lista.error} onRetry={lista.reload} />}
          {!lista.loading && lista.data && (
            <>
              <ProductGrid products={lista.data.produtos}
                emptyMessage={busca ? `Nenhum produto encontrado para “${busca}”. Tente outras palavras ou remova filtros.`
                  : jaComprei ? 'Nenhum produto que você já comprou com esses filtros.' : 'Nenhum produto com esses filtros.'} />
              {lista.data.paginacao.total_paginas > 1 && (
                <nav aria-label="Páginas" className="mt-10 flex flex-wrap items-center justify-center gap-2">
                  <button disabled={pagina <= 1} onClick={() => goToPage(pagina - 1)}
                    className="grid h-10 w-10 place-items-center rounded-full bg-white disabled:opacity-30" aria-label="Página anterior">
                    <Icon name="left" className="h-4 w-4" />
                  </button>
                  {Array.from({ length: lista.data.paginacao.total_paginas }, (_, i) => i + 1).map((p) => (
                    <button key={p} onClick={() => goToPage(p)} aria-current={p === pagina ? 'page' : undefined}
                      className={`h-10 min-w-10 rounded-full px-3 font-medium ${p === pagina ? 'bg-brand text-white' : 'bg-white hover:bg-black/5'}`}>
                      {p}
                    </button>
                  ))}
                  <button disabled={pagina >= lista.data.paginacao.total_paginas} onClick={() => goToPage(pagina + 1)}
                    className="grid h-10 w-10 place-items-center rounded-full bg-white disabled:opacity-30" aria-label="Próxima página">
                    <Icon name="right" className="h-4 w-4" />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {gaveta && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Fechar filtros" onClick={() => setFiltersOpen(false)} className="absolute inset-0 h-full w-full bg-black/50" />
          <div id="filtros-catalogo" role="dialog" aria-modal="true" aria-label="Filtros"
            className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-panel bg-surface shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
              <h2 className="text-lg font-extrabold">Filtros</h2>
              <button type="button" aria-label="Fechar" onClick={() => setFiltersOpen(false)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white">
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{sidebar}</div>
            <div className="flex gap-3 border-t border-black/10 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={limparFiltros} className="min-h-12 flex-1 rounded-cta bg-surface px-4 font-extrabold text-brand">Limpar</button>
              <button type="button" onClick={() => setFiltersOpen(false)} className="min-h-12 flex-[2] rounded-cta bg-brand px-4 font-extrabold text-white">
                Aplicar{total !== undefined ? ` (${total} ${total === 1 ? 'produto' : 'produtos'})` : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-brand/10 py-1 pl-3 pr-1 text-brand">
      {label}
      <button onClick={onRemove} aria-label={`Remover filtro ${label}`} className="-my-2 grid h-11 w-11 place-items-center rounded-full hover:bg-brand/20 md:my-0 md:h-6 md:w-6">
        <Icon name="close" className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
