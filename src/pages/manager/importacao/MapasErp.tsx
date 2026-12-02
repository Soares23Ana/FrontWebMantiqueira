import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, errorMessage } from '../../../api/client';
import Button from '../../../components/Button';
import CategoriaPicker from '../../../components/manager/CategoriaPicker';
import MenuLinha from '../../../components/manager/MenuLinha';
import type { ItemMenuLinha } from '../../../components/manager/MenuLinha';
import Pagination from '../../../components/manager/Pagination';
import SearchBox from '../../../components/manager/SearchBox';
import ToggleSalvando, { IndicadorAcao } from '../../../components/manager/ToggleSalvando';
import { ErrorState, FormError, Loading } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { useExclusao } from '../../../components/manager/ConfirmarExclusao';
import { useAcao } from '../../../hooks/useAcao';
import { useApi, useDebounced } from '../../../hooks/useApi';
import { formatDateTime } from '../../../utils/format';
import { nomeDe, opcoesDeCategoria } from '../../../utils/importacao';
import type { OpcaoCategoria } from '../../../utils/importacao';
import { plural } from '../../../utils/plural';
import type { Abreviacao, Categoria, MapaCategoriaErp, MapaFabricante, Marca, MarcaPorPalavra, Paginacao, TipoAbreviacao } from '../../../types';

const TIPOS_MAPA = ['Categorias', 'Fabricantes', 'Marcas por palavra', 'Abreviações'] as const;
export type TipoMapa = (typeof TIPOS_MAPA)[number];
/** ?tipo= da URL para abrir direto um tipo de tradução. */
export const TIPO_DA_URL: Record<string, TipoMapa> = { categorias: 'Categorias', fabricantes: 'Fabricantes', 'marcas-nome': 'Marcas por palavra', abreviacoes: 'Abreviações' };

const campo = 'min-h-11 w-full min-w-0 rounded-control border border-black/10 bg-white px-3 py-2 text-sm md:min-h-0';
const chave = (c: number | null, s: number | null) => (c ? (s ? `${c}-${s}` : `${c}`) : '');

// Traduções do sistema da empresa: como os nomes da planilha viram categorias, marcas e nomes do site.
// Sem abas pesadas: um seletor leve de tipo; em cada tipo, primeiro o que está pendente e, recolhido, o que já foi traduzido.
export default function MapasErp({ onMudou, tipoInicial = 'Categorias' }: { onMudou?: () => void; tipoInicial?: TipoMapa }) {
  const [tipo, setTipo] = useState<TipoMapa>(tipoInicial);
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Tipo de tradução" className="inline-flex flex-wrap gap-1 rounded-pill bg-surface p-1">
        {TIPOS_MAPA.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
            className={`min-h-11 rounded-pill px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-brand md:min-h-9 ${tipo === t ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      {tipo === 'Categorias' && <MapaCategorias onMudou={onMudou} />}
      {tipo === 'Fabricantes' && <MapaFabricantes />}
      {tipo === 'Marcas por palavra' && <MapaMarcasPalavra />}
      {tipo === 'Abreviações' && <MapaAbreviacoes />}
    </div>
  );
}

function Tabela({ cabecalho, vazio, isVazio, carregando, rodape, children }: {
  cabecalho: string[]; vazio: string; isVazio: boolean; carregando: boolean; rodape?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-card border border-black/10 bg-white">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="bg-surface text-muted"><tr>{cabecalho.map((h, i) => <th key={h || i} className="whitespace-nowrap px-4 py-3 font-medium">{h || <span className="sr-only">Ações</span>}</th>)}</tr></thead>
          <tbody className="[&>tr]:border-t [&>tr]:border-black/10">
            {carregando && <tr><td colSpan={cabecalho.length}><Loading className="py-8" /></td></tr>}
            {children}
          </tbody>
        </table>
      </div>
      {isVazio && <p className="p-8 text-center text-muted">{vazio}</p>}
      {rodape}
    </div>
  );
}

/** "Atualizado em ..." embaixo do nome. */
const Quando = ({ m }: { m: { criado_em?: string; atualizado_em?: string } }) => {
  const data = m.atualizado_em ?? m.criado_em;
  return data ? <span className="block text-xs font-normal text-muted">{m.atualizado_em ? 'Atualizado' : 'Criado'} em {formatDateTime(data)}</span> : null;
};

/** Bloco recolhível "Já traduzidas (N)". */
function Recolhido({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="group rounded-card border border-black/10 bg-white">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-extrabold">
        {titulo}<span aria-hidden="true" className="text-muted transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-3 border-t border-black/10 p-4">{children}</div>
    </details>
  );
}

const rotuloCategoria = (m: Pick<MapaCategoriaErp, 'categoria' | 'subcategoria'>) => [nomeDe(m.categoria), nomeDe(m.subcategoria)].filter(Boolean).join(' > ');

// ---------- Categorias ----------

function MapaCategorias({ onMudou }: { onMudou?: () => void }) {
  const toast = useToast();
  const exc = useExclusao();
  const acao = useAcao();
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pagePend, setPagePend] = useState(1);
  const [editando, setEditando] = useState<number | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);
  // Traduções alteradas agora sem atualizar os produtos: só elas oferecem "Aplicar aos produtos sem categoria".
  const [alterados, setAlterados] = useState<Set<number>>(new Set());
  const termo = useDebounced(busca.trim());
  const categorias = useApi(() => api.get<{ categorias: Categoria[] }>('/categorias'), []);
  const pendentes = useApi(
    () => api.get<{ itens: MapaCategoriaErp[]; paginacao: Paginacao }>('/mapas/categorias-erp', { pendentes: true, pagina: pagePend, limite: 20 }),
    [pagePend],
  );
  const mapeados = useApi(
    () => api.get<{ itens: MapaCategoriaErp[]; paginacao: Paginacao }>('/mapas/categorias-erp', { pendentes: false, busca: termo, pagina: page, limite: pageSize }),
    [termo, page, pageSize],
  );
  const opcoes = opcoesDeCategoria(categorias.data?.categorias ?? []);
  const recarregar = () => { pendentes.reload(); mapeados.reload(); onMudou?.(); };

  // "Vai para:" de uma linha pendente: salva e já aplica aos produtos dela.
  const destinar = (m: MapaCategoriaErp, o: OpcaoCategoria | null) => {
    if (!o) return;
    void acao.executar(`cat-${m.id}`, {
      chamada: () => api.put<{ atualizados?: number }>(`/mapas/categorias-erp/${m.id}`, { id_categoria: o.id_categoria, id_subcategoria: o.id_subcategoria, aplicar_aos_produtos: true }),
      sucesso: (r) => `“${m.nome_erp}” vai para ${o.rotulo}. ${plural(r?.atualizados ?? 0, 'produto atualizado', 'produtos atualizados')}.`,
      depois: () => setTimeout(recarregar, 600),
    });
  };
  const aplicar = (m: MapaCategoriaErp) => {
    void acao.executar(`cat-${m.id}`, {
      chamada: () => api.put<{ atualizados?: number }>(`/mapas/categorias-erp/${m.id}`, { id_categoria: m.id_categoria, id_subcategoria: m.id_subcategoria, aplicar_aos_produtos: true }),
      sucesso: (r) => `${plural(r?.atualizados ?? 0, 'produto sem categoria recebeu', 'produtos sem categoria receberam')} “${rotuloCategoria(m)}”.`,
      depois: () => { setAlterados((s) => { const n = new Set(s); n.delete(m.id); return n; }); mapeados.reload(); },
    });
  };
  const excluir = (m: MapaCategoriaErp) => exc.pedir({
    alvo: `Tradução de “${m.nome_erp}”`,
    descricao: 'Os produtos continuam com a categoria que já têm.',
    excluir: (corpo) => api.del(`/mapas/categorias-erp/${m.id}`, corpo),
    sucesso: 'Tradução excluída.',
    depois: recarregar,
  });
  const nPend = pendentes.data?.paginacao.total ?? 0;

  return (
    <div className="space-y-4">
      {exc.janela}
      <section aria-labelledby="cat-pendentes" className="space-y-3">
        <h3 id="cat-pendentes" className="font-extrabold">Sem lugar no site ({nPend.toLocaleString('pt-BR')})</h3>
        {pendentes.error ? <ErrorState error={pendentes.error} onRetry={pendentes.reload} className="py-6" />
          : pendentes.loading && !pendentes.data ? <Loading className="py-6" />
          : nPend === 0 ? <p className="rounded-card bg-green-50 p-4 text-sm font-medium text-green-800 dark:bg-green-900/20 dark:text-green-100">Todas as categorias do sistema da empresa já têm lugar no site.</p>
          : (
            <ul className="grid gap-2">
              {pendentes.data?.itens.map((m) => (
                <li key={m.id} className="grid gap-2 rounded-card border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-600/50 dark:bg-amber-900/10 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-extrabold" title={m.nome_erp}>{m.nome_erp}</p>
                    <p className="text-xs text-muted">{plural(m.total_produtos, 'produto', 'produtos')}</p>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-sm font-medium">Vai para:</span>
                    <div className="min-w-0 flex-1">
                      <CategoriaPicker opcoes={opcoes} value="" onChange={(o) => destinar(m, o)} disabled={acao.estado(`cat-${m.id}`) === 'salvando'}
                        label={`Vai para: categoria do site para ${m.nome_erp}`} />
                    </div>
                    <IndicadorAcao estado={acao.estado(`cat-${m.id}`)} />
                  </div>
                  <div className="justify-self-end">
                    {exc.pode && <MenuLinha rotulo={`Ações de ${m.nome_erp}`} itens={[{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(m) }]} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        {pendentes.data && pendentes.data.paginacao.total > 20 && (
          <Pagination page={pagePend} pageSize={20} total={pendentes.data.paginacao.total} onPageChange={setPagePend} onPageSizeChange={() => {}} />
        )}
      </section>

      <Recolhido titulo={`Já traduzidas (${(mapeados.data?.paginacao.total ?? 0).toLocaleString('pt-BR')})`}>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={busca} onChange={(v) => { setBusca(v); setPage(1); }} placeholder="Buscar nome do sistema da empresa..." />
          <Button variant="primary" className="px-4 py-2 text-sm" onClick={() => setNovoAberto((v) => !v)}>Nova tradução</Button>
        </div>
        {novoAberto && <NovoMapaCategoria opcoes={opcoes} onFechar={() => setNovoAberto(false)} onSalvo={() => { setNovoAberto(false); recarregar(); }} />}
        {mapeados.error ? <ErrorState error={mapeados.error} onRetry={mapeados.reload} /> : (
          <Tabela cabecalho={['Nome no sistema da empresa', 'Vai para', 'Produtos', '']}
            isVazio={!mapeados.loading && mapeados.data?.itens.length === 0} vazio="Nenhuma tradução encontrada."
            carregando={mapeados.loading && !mapeados.data}
            rodape={mapeados.data && mapeados.data.paginacao.total > 0 && <Pagination page={page} pageSize={pageSize} total={mapeados.data.paginacao.total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}>
            {mapeados.data?.itens.map((m) => editando === m.id ? (
              <tr key={m.id}><td colSpan={4} className="p-3">
                <EditarMapaCategoria mapa={m} opcoes={opcoes} onCancelar={() => setEditando(null)}
                  onSalvo={(aplicou) => {
                    setEditando(null);
                    setAlterados((s) => { const n = new Set(s); if (aplicou) n.delete(m.id); else n.add(m.id); return n; });
                    recarregar();
                  }} />
              </td></tr>
            ) : (
              <tr key={m.id}>
                <td className="px-4 py-3 font-medium">{m.nome_erp}<Quando m={m} /></td>
                <td className="px-4">{rotuloCategoria(m) || <span className="text-muted">—</span>}</td>
                <td className="px-4">{m.total_produtos.toLocaleString('pt-BR')}</td>
                <td className="px-4 py-1 text-right">
                  <span className="inline-flex items-center gap-1">
                    <IndicadorAcao estado={acao.estado(`cat-${m.id}`)} />
                    <MenuLinha rotulo={`Ações de ${m.nome_erp}`} itens={[
                      { rotulo: 'Editar', onSelect: () => setEditando(m.id) },
                      ...(alterados.has(m.id) && m.id_categoria ? [{ rotulo: 'Aplicar aos produtos sem categoria', onSelect: () => aplicar(m) }] : []),
                      ...(exc.pode ? [{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(m) }] : []),
                    ]} />
                  </span>
                </td>
              </tr>
            ))}
          </Tabela>
        )}
      </Recolhido>
    </div>
  );
}

function EditarMapaCategoria({ mapa, opcoes, onCancelar, onSalvo }: { mapa: MapaCategoriaErp; opcoes: OpcaoCategoria[]; onCancelar: () => void; onSalvo: (aplicou: boolean) => void }) {
  const toast = useToast();
  const [escolha, setEscolha] = useState(chave(mapa.id_categoria, mapa.id_subcategoria));
  const [aplicar, setAplicar] = useState(true);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const o = opcoes.find((x) => x.chave === escolha);
    if (!o) { setErro('Escolha a categoria do site.'); return; }
    setSalvando(true);
    setErro('');
    try {
      const r = await api.put<{ atualizados?: number }>(`/mapas/categorias-erp/${mapa.id}`, { id_categoria: o.id_categoria, id_subcategoria: o.id_subcategoria, aplicar_aos_produtos: aplicar });
      toast(aplicar ? `Tradução salva. ${plural(r?.atualizados ?? 0, 'produto atualizado', 'produtos atualizados')}.` : 'Tradução salva.');
      onSalvo(aplicar);
    } catch (err) {
      setErro(errorMessage(err));
      setSalvando(false);
    }
  };
  return (
    <form onSubmit={salvar} className="grid gap-3 rounded-box bg-surface p-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] md:items-end">
      <p className="font-extrabold md:self-center">{mapa.nome_erp}</p>
      <CategoriaPicker opcoes={opcoes} value={escolha} onChange={(o) => setEscolha(o?.chave ?? '')} label={`Vai para: categoria do site para ${mapa.nome_erp}`} showLabel />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" className="px-4 py-2 text-sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={onCancelar}>Cancelar</Button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm md:col-span-3">
        <input type="checkbox" checked={aplicar} onChange={(e) => setAplicar(e.target.checked)} className="h-4 w-4" />
        Atualizar também os produtos com esse nome do sistema da empresa
      </label>
      {erro && <small role="alert" className="text-accent md:col-span-3">{erro}</small>}
    </form>
  );
}

function NovoMapaCategoria({ opcoes, onFechar, onSalvo }: { opcoes: OpcaoCategoria[]; onFechar: () => void; onSalvo: () => void }) {
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [escolha, setEscolha] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const o = opcoes.find((x) => x.chave === escolha);
    if (!nome.trim() || !o) { setErro('Preencha o nome do sistema da empresa e escolha a categoria do site.'); return; }
    try {
      await api.post('/mapas/categorias-erp', { nome_erp: nome.trim(), id_categoria: o.id_categoria, ...(o.id_subcategoria ? { id_subcategoria: o.id_subcategoria } : {}) });
      toast('Tradução criada.');
      onSalvo();
    } catch (err) {
      setErro(errorMessage(err));
    }
  };
  return (
    <form onSubmit={salvar} aria-label="Nova tradução de categoria" className="grid gap-3 rounded-card border border-black/10 bg-white p-4 md:grid-cols-2">
      <label className="grid gap-1.5 text-sm text-muted">Nome no sistema da empresa
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} placeholder="Ex.: HIG. PESSOAL" className={campo} />
      </label>
      <CategoriaPicker opcoes={opcoes} value={escolha} onChange={(o) => setEscolha(o?.chave ?? '')} label="Vai para" showLabel />
      <div className="md:col-span-2"><FormError message={erro} /></div>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" variant="primary" className="px-4 py-2 text-sm">Criar tradução</Button>
        <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={onFechar}>Cancelar</Button>
      </div>
    </form>
  );
}

// ---------- Fabricantes ----------

const NOVA_MARCA = '__nova__';

function MapaFabricantes() {
  const toast = useToast();
  const exc = useExclusao();
  const acao = useAcao();
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pagePend, setPagePend] = useState(1);
  const [editando, setEditando] = useState<number | 'novo' | null>(null);
  const [alterados, setAlterados] = useState<Set<number>>(new Set());
  const termo = useDebounced(busca.trim());
  const marcas = useApi(() => api.get<{ marcas: Marca[] }>('/marcas'), []);
  const pendentes = useApi(
    () => api.get<{ itens: MapaFabricante[]; paginacao: Paginacao }>('/mapas/fabricantes', { pendentes: true, pagina: pagePend, limite: 20 }),
    [pagePend],
  );
  const mapeados = useApi(
    () => api.get<{ itens: MapaFabricante[]; paginacao: Paginacao }>('/mapas/fabricantes', { pendentes: false, busca: termo, pagina: page, limite: pageSize }),
    [termo, page, pageSize],
  );
  const recarregar = () => { pendentes.reload(); mapeados.reload(); marcas.reload(); };

  const destinar = (m: MapaFabricante, valor: string) => {
    if (!valor) return;
    const marca = valor === NOVA_MARCA ? { nome_marca_nova: m.nome_erp } : { id_marca: Number(valor) };
    const nome = valor === NOVA_MARCA ? m.nome_erp : marcas.data?.marcas.find((x) => String(x.id_marca) === valor)?.nome ?? '';
    void acao.executar(`fab-${m.id}`, {
      chamada: () => api.put<{ atualizados?: number }>(`/mapas/fabricantes/${m.id}`, { ...marca, aplicar_aos_produtos: true }),
      sucesso: (r) => `“${m.nome_erp}” vai para a marca ${nome}. ${plural(r?.atualizados ?? 0, 'produto atualizado', 'produtos atualizados')}.`,
      depois: () => setTimeout(recarregar, 600),
    });
  };
  const aplicar = (m: MapaFabricante) => {
    void acao.executar(`fab-${m.id}`, {
      chamada: () => api.put<{ atualizados?: number }>(`/mapas/fabricantes/${m.id}`, { id_marca: m.id_marca, aplicar_aos_produtos: true }),
      sucesso: (r) => `${plural(r?.atualizados ?? 0, 'produto recebeu', 'produtos receberam')} a marca “${nomeDe(m.marca)}”.`,
      depois: () => { setAlterados((s) => { const n = new Set(s); n.delete(m.id); return n; }); mapeados.reload(); },
    });
  };
  const excluir = (m: MapaFabricante) => exc.pedir({
    alvo: `Tradução de “${m.nome_erp}”`,
    descricao: 'Os produtos continuam com a marca que já têm.',
    excluir: (corpo) => api.del(`/mapas/fabricantes/${m.id}`, corpo),
    sucesso: 'Tradução excluída.',
    depois: recarregar,
  });
  const nPend = pendentes.data?.paginacao.total ?? 0;

  return (
    <div className="space-y-4">
      {exc.janela}
      <section aria-labelledby="fab-pendentes" className="space-y-3">
        <h3 id="fab-pendentes" className="font-extrabold">Sem marca no site ({nPend.toLocaleString('pt-BR')})</h3>
        {pendentes.error ? <ErrorState error={pendentes.error} onRetry={pendentes.reload} className="py-6" />
          : pendentes.loading && !pendentes.data ? <Loading className="py-6" />
          : nPend === 0 ? <p className="rounded-card bg-green-50 p-4 text-sm font-medium text-green-800 dark:bg-green-900/20 dark:text-green-100">Todos os fabricantes já têm marca no site.</p>
          : (
            <ul className="grid gap-2">
              {pendentes.data?.itens.map((m) => (
                <li key={m.id} className="grid gap-2 rounded-card border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-600/50 dark:bg-amber-900/10 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-extrabold" title={m.nome_erp}>{m.nome_erp}</p>
                    <p className="text-xs text-muted">{plural(m.total_produtos, 'produto', 'produtos')}</p>
                  </div>
                  <label className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <span className="shrink-0">Vai para:</span>
                    <select value="" onChange={(e) => destinar(m, e.target.value)} disabled={acao.estado(`fab-${m.id}`) === 'salvando'}
                      aria-label={`Vai para: marca do site para ${m.nome_erp}`} className={`${campo} flex-1 font-normal`}>
                      <option value="">Escolha a marca</option>
                      <option value={NOVA_MARCA}>Criar a marca “{m.nome_erp}”</option>
                      {marcas.data?.marcas.map((x) => <option key={x.id_marca} value={x.id_marca}>{x.nome}</option>)}
                    </select>
                    <IndicadorAcao estado={acao.estado(`fab-${m.id}`)} />
                  </label>
                  <div className="justify-self-end">
                    {exc.pode && <MenuLinha rotulo={`Ações de ${m.nome_erp}`} itens={[{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(m) }]} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        {pendentes.data && pendentes.data.paginacao.total > 20 && (
          <Pagination page={pagePend} pageSize={20} total={pendentes.data.paginacao.total} onPageChange={setPagePend} onPageSizeChange={() => {}} />
        )}
      </section>

      <Recolhido titulo={`Já traduzidos (${(mapeados.data?.paginacao.total ?? 0).toLocaleString('pt-BR')})`}>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={busca} onChange={(v) => { setBusca(v); setPage(1); }} placeholder="Buscar fabricante..." />
          <Button variant="primary" className="px-4 py-2 text-sm" onClick={() => setEditando(editando === 'novo' ? null : 'novo')}>Nova tradução</Button>
        </div>
        {editando === 'novo' && <EditarFabricante mapa={null} marcas={marcas.data?.marcas ?? []} onCancelar={() => setEditando(null)} onSalvo={() => { setEditando(null); recarregar(); }} />}
        {mapeados.error ? <ErrorState error={mapeados.error} onRetry={mapeados.reload} /> : (
          <Tabela cabecalho={['Fabricante no sistema da empresa', 'Marca do site', 'Produtos', '']}
            isVazio={!mapeados.loading && mapeados.data?.itens.length === 0} vazio="Nenhuma tradução encontrada."
            carregando={mapeados.loading && !mapeados.data}
            rodape={mapeados.data && mapeados.data.paginacao.total > 0 && <Pagination page={page} pageSize={pageSize} total={mapeados.data.paginacao.total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}>
            {mapeados.data?.itens.map((m) => editando === m.id ? (
              <tr key={m.id}><td colSpan={4} className="p-3">
                <EditarFabricante mapa={m} marcas={marcas.data?.marcas ?? []} onCancelar={() => setEditando(null)}
                  onSalvo={(aplicou) => {
                    setEditando(null);
                    setAlterados((s) => { const n = new Set(s); if (aplicou) n.delete(m.id); else n.add(m.id); return n; });
                    recarregar();
                  }} />
              </td></tr>
            ) : (
              <tr key={m.id}>
                <td className="px-4 py-3 font-medium">{m.nome_erp}<Quando m={m} /></td>
                <td className="px-4">{nomeDe(m.marca) || <span className="text-muted">—</span>}</td>
                <td className="px-4">{m.total_produtos.toLocaleString('pt-BR')}</td>
                <td className="px-4 py-1 text-right">
                  <span className="inline-flex items-center gap-1">
                    <IndicadorAcao estado={acao.estado(`fab-${m.id}`)} />
                    <MenuLinha rotulo={`Ações de ${m.nome_erp}`} itens={[
                      { rotulo: 'Editar', onSelect: () => setEditando(m.id) },
                      ...(alterados.has(m.id) && m.id_marca ? [{ rotulo: 'Aplicar aos produtos', onSelect: () => aplicar(m) }] : []),
                      ...(exc.pode ? [{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(m) }] : []),
                    ] satisfies ItemMenuLinha[]} />
                  </span>
                </td>
              </tr>
            ))}
          </Tabela>
        )}
      </Recolhido>
    </div>
  );
}

function EditarFabricante({ mapa, marcas, onCancelar, onSalvo }: { mapa: MapaFabricante | null; marcas: Marca[]; onCancelar: () => void; onSalvo: (aplicou: boolean) => void }) {
  const toast = useToast();
  const [nomeErp, setNomeErp] = useState(mapa?.nome_erp ?? '');
  const [idMarca, setIdMarca] = useState(mapa?.id_marca ? String(mapa.id_marca) : '');
  const [criar, setCriar] = useState(false);
  const [nomeNova, setNomeNova] = useState(mapa?.nome_erp ?? '');
  const [aplicar, setAplicar] = useState(true);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!mapa && !nomeErp.trim()) { setErro('Preencha o nome do fabricante no sistema da empresa.'); return; }
    if (criar ? !nomeNova.trim() : !idMarca) { setErro(criar ? 'Digite o nome da marca nova.' : 'Escolha a marca do site.'); return; }
    const marca = criar ? { nome_marca_nova: nomeNova.trim() } : { id_marca: Number(idMarca) };
    setSalvando(true);
    setErro('');
    try {
      if (mapa) {
        const r = await api.put<{ atualizados?: number }>(`/mapas/fabricantes/${mapa.id}`, { ...marca, aplicar_aos_produtos: aplicar });
        toast(aplicar ? `Tradução salva. ${plural(r?.atualizados ?? 0, 'produto atualizado', 'produtos atualizados')}.` : 'Tradução salva.');
      } else {
        await api.post('/mapas/fabricantes', { nome_erp: nomeErp.trim(), ...marca });
        toast('Tradução criada.');
      }
      onSalvo(aplicar);
    } catch (err) {
      setErro(errorMessage(err));
      setSalvando(false);
    }
  };
  return (
    <form onSubmit={salvar} aria-label={mapa ? `Editar a tradução de ${mapa.nome_erp}` : 'Nova tradução de fabricante'} className="grid gap-3 rounded-box bg-surface p-3 md:grid-cols-2">
      {mapa ? <p className="font-extrabold md:self-center">{mapa.nome_erp}</p> : (
        <label className="grid gap-1.5 text-sm text-muted">Fabricante no sistema da empresa
          <input value={nomeErp} onChange={(e) => setNomeErp(e.target.value)} maxLength={120} className={campo} />
        </label>
      )}
      {criar ? (
        <label className="grid gap-1.5 text-sm text-muted">Nome da marca nova
          <input value={nomeNova} onChange={(e) => setNomeNova(e.target.value)} maxLength={80} className={campo} />
        </label>
      ) : (
        <label className="grid gap-1.5 text-sm text-muted">Marca do site
          <select value={idMarca} onChange={(e) => setIdMarca(e.target.value)} className={campo}>
            <option value="">Escolha a marca</option>
            {marcas.map((m) => <option key={m.id_marca} value={m.id_marca}>{m.nome}</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm md:col-span-2">
        <button type="button" onClick={() => setCriar((v) => !v)} className="min-h-11 font-medium text-brand underline md:min-h-0">{criar ? 'Escolher marca existente' : 'Criar marca nova'}</button>
        {mapa && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={aplicar} onChange={(e) => setAplicar(e.target.checked)} className="h-4 w-4" />
            Atualizar também os produtos desse fabricante
          </label>
        )}
      </div>
      {erro && <small role="alert" className="text-accent md:col-span-2">{erro}</small>}
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" variant="primary" className="px-4 py-2 text-sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}

// ---------- Marcas por palavra no nome ----------

type ListaRegras = { itens: MarcaPorPalavra[]; paginacao: Paginacao };
const idDaResposta = (r: unknown): number | null => {
  const o = (r ?? {}) as { id?: unknown; item?: { id?: unknown }; regra?: { id?: unknown } };
  const id = o.item?.id ?? o.regra?.id ?? o.id;
  return typeof id === 'number' ? id : null;
};

// Regras "palavra no nome → marca": um produto cujo nome tem a palavra vai para a marca escolhida (ex.: HUGGIES → Huggies).
// Mudou ou ligou uma regra sem aplicar? Só essa linha mostra "Aplicar aos produtos".
function MapaMarcasPalavra() {
  const toast = useToast();
  const exc = useExclusao();
  const acao = useAcao();
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editando, setEditando] = useState<number | 'novo' | null>(null);
  const [alterados, setAlterados] = useState<Set<number>>(new Set());
  const termo = useDebounced(busca.trim());
  const marcas = useApi(() => api.get<{ marcas: Marca[] }>('/marcas'), []);
  const lista = useApi(() => api.get<ListaRegras>('/mapas/marcas-nome', { busca: termo, pagina: page, limite: pageSize }), [termo, page, pageSize]);
  const listaMarcas = marcas.data?.marcas ?? [];
  const itens = lista.data?.itens ?? [];
  const total = lista.data?.paginacao?.total ?? itens.length;
  const nomeMarca = (r: MarcaPorPalavra) => nomeDe(r.marca) || listaMarcas.find((m) => m.id_marca === r.id_marca)?.nome || '';
  const marcar = (id: number, alterado: boolean) => setAlterados((s) => { const n = new Set(s); if (alterado) n.add(id); else n.delete(id); return n; });
  const trocarAtivo = (id: number, ativo: boolean) => lista.setData((d) => d && { ...d, itens: d.itens.map((x) => (x.id === id ? { ...x, ativo } : x)) });

  const ligar = (r: MarcaPorPalavra, ativo: boolean) => {
    void acao.executar(`mp-${r.id}`, {
      aplicar: () => trocarAtivo(r.id, ativo),
      reverter: () => trocarAtivo(r.id, !ativo),
      chamada: () => api.put(`/mapas/marcas-nome/${r.id}`, { ativo }),
      sucesso: ativo ? `Regra “${r.palavra}” ligada.` : `Regra “${r.palavra}” desligada. Os produtos continuam com a marca que já têm.`,
      depois: () => { if (ativo) marcar(r.id, true); },
    });
  };
  const aplicar = (r: MarcaPorPalavra) => {
    void acao.executar(`mp-${r.id}`, {
      chamada: () => api.put<{ atualizados?: number }>(`/mapas/marcas-nome/${r.id}`, { aplicar_aos_produtos: true }),
      sucesso: (res) => `${plural(res?.atualizados ?? 0, 'produto recebeu', 'produtos receberam')} a marca “${nomeMarca(r)}”.`,
      depois: () => marcar(r.id, false),
    });
  };
  const excluir = (r: MarcaPorPalavra) => exc.pedir({
    alvo: `Regra “${r.palavra}”`,
    descricao: 'Os produtos continuam com a marca que já têm.',
    excluir: (corpo) => api.del(`/mapas/marcas-nome/${r.id}`, corpo),
    sucesso: 'Regra excluída.',
    depois: () => { marcar(r.id, false); lista.reload(); },
  });
  const salvo = (id: number | null) => { setEditando(null); if (id) marcar(id, true); lista.reload(); };

  return (
    <div className="space-y-4">
      {exc.janela}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={busca} onChange={(v) => { setBusca(v); setPage(1); }} placeholder="Buscar palavra..." />
        <Button variant="primary" className="px-4 py-2 text-sm" onClick={() => setEditando(editando === 'novo' ? null : 'novo')}>Nova regra</Button>
      </div>
      {editando === 'novo' && <EditarRegraMarca regra={null} marcas={listaMarcas} onCancelar={() => setEditando(null)} onSalvo={salvo} />}
      {lista.error ? <ErrorState error={lista.error} onRetry={lista.reload} /> : (
        <Tabela cabecalho={['Palavra no nome', 'Vai para a marca', 'Prioridade', 'Ligada', '']}
          isVazio={!lista.loading && itens.length === 0}
          vazio={termo ? 'Nenhuma regra com essa palavra.' : 'Nenhuma regra ainda. Exemplo: a palavra “HUGGIES” no nome leva o produto para a marca Huggies.'}
          carregando={lista.loading && !lista.data}
          rodape={total > 0 && <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}>
          {itens.map((r) => editando === r.id ? (
            <tr key={r.id}><td colSpan={5} className="p-3">
              <EditarRegraMarca regra={r} marcas={listaMarcas} onCancelar={() => setEditando(null)} onSalvo={salvo} />
            </td></tr>
          ) : (
            <tr key={r.id} className={r.ativo ? '' : 'text-muted'}>
              <td className="px-4 py-3"><span className="font-mono font-extrabold">{r.palavra}</span><Quando m={r} /></td>
              <td className="px-4">{nomeMarca(r) || <span className="text-muted">—</span>}</td>
              <td className="px-4 tabular-nums">{r.prioridade ?? 0}</td>
              <td className="px-4">
                <ToggleSalvando checked={r.ativo} label={`Regra ${r.palavra} ligada`} onChange={(v) => ligar(r, v)} estado={acao.estado(`mp-${r.id}`)} />
              </td>
              <td className="px-4 py-1 text-right">
                <span className="inline-flex items-center gap-2">
                  {alterados.has(r.id) && r.ativo && (
                    <Button variant="ghost" className="whitespace-nowrap px-3 py-1.5 text-sm" disabled={acao.estado(`mp-${r.id}`) === 'salvando'}
                      aria-label={`Aplicar a regra ${r.palavra} aos produtos`} onClick={() => aplicar(r)}>
                      Aplicar aos produtos
                    </Button>
                  )}
                  <MenuLinha rotulo={`Ações da regra ${r.palavra}`} itens={[
                    { rotulo: 'Editar', onSelect: () => setEditando(r.id) },
                    ...(exc.pode ? [{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(r) }] : []),
                  ]} />
                </span>
              </td>
            </tr>
          ))}
        </Tabela>
      )}
    </div>
  );
}

function EditarRegraMarca({ regra, marcas, onCancelar, onSalvo }: {
  regra: MarcaPorPalavra | null; marcas: Marca[]; onCancelar: () => void; onSalvo: (id: number | null) => void;
}) {
  const toast = useToast();
  const [palavra, setPalavra] = useState(regra?.palavra ?? '');
  const [idMarca, setIdMarca] = useState(regra?.id_marca ? String(regra.id_marca) : '');
  const [prioridade, setPrioridade] = useState(regra ? String(regra.prioridade ?? 0) : '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const p = palavra.trim();
    if (!p) { setErro('Digite a palavra que aparece no nome do produto.'); return; }
    if (!idMarca) { setErro('Escolha a marca.'); return; }
    const prio = prioridade.trim() === '' ? undefined : Number(prioridade);
    if (prio !== undefined && (!Number.isInteger(prio) || prio < 0 || prio > 999)) { setErro('A prioridade é um número inteiro de 0 a 999.'); return; }
    setSalvando(true);
    setErro('');
    const corpo = { palavra: p, id_marca: Number(idMarca), ...(prio !== undefined ? { prioridade: prio } : {}) };
    try {
      const r = regra ? await api.put(`/mapas/marcas-nome/${regra.id}`, corpo) : await api.post('/mapas/marcas-nome', { ...corpo, ativo: true });
      toast(`${regra ? 'Regra salva' : 'Regra criada'}. Use “Aplicar aos produtos” para atualizar os produtos que já existem.`);
      onSalvo(regra ? regra.id : idDaResposta(r));
    } catch (err) {
      setErro(errorMessage(err));
      setSalvando(false);
    }
  };
  return (
    <form onSubmit={salvar} aria-label={regra ? `Editar a regra ${regra.palavra}` : 'Nova regra de marca'} className="grid gap-3 rounded-box bg-surface p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
      <label className="grid gap-1.5 text-sm text-muted">Palavra no nome
        <input value={palavra} onChange={(e) => setPalavra(e.target.value)} maxLength={60} placeholder="Ex.: HUGGIES" className={campo} />
      </label>
      <label className="grid gap-1.5 text-sm text-muted">Vai para a marca
        <select value={idMarca} onChange={(e) => setIdMarca(e.target.value)} className={campo}>
          <option value="">Escolha a marca</option>
          {marcas.map((m) => <option key={m.id_marca} value={m.id_marca}>{m.nome}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm text-muted">Prioridade
        <input type="number" inputMode="numeric" min={0} max={999} value={prioridade} onChange={(e) => setPrioridade(e.target.value)} placeholder="0" className={campo} />
      </label>
      <p className="text-xs text-muted md:col-span-3">Se o nome tiver duas palavras com regra, vale a de prioridade maior.</p>
      {erro && <small role="alert" className="text-accent md:col-span-3">{erro}</small>}
      <div className="flex gap-2 md:col-span-3">
        <Button type="submit" variant="primary" className="px-4 py-2 text-sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}

// ---------- Abreviações ----------

export const TIPO_ABREVIACAO: Record<TipoAbreviacao, { rotulo: string; ajuda: string }> = {
  expandir: { rotulo: 'Expandir', ajuda: 'Troca pela palavra completa (ex.: “RP.” vira “Fralda Geriátrica”).' },
  ambigua: { rotulo: 'Ambígua', ajuda: 'Pode querer dizer mais de uma coisa: o nome fica marcado para revisar.' },
  minuscula: { rotulo: 'Minúscula', ajuda: 'Palavra curta que fica em letra minúscula no meio do nome (ex.: “de”, “com”).' },
};
const TIPOS = Object.keys(TIPO_ABREVIACAO) as TipoAbreviacao[];

function MapaAbreviacoes() {
  const toast = useToast();
  const exc = useExclusao();
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoAbreviacao | ''>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editando, setEditando] = useState<number | 'novo' | null>(null);
  const termo = useDebounced(busca.trim());
  const lista = useApi(
    () => api.get<{ itens: Abreviacao[]; paginacao: Paginacao }>('/mapas/abreviacoes', { tipo, busca: termo, pagina: page, limite: pageSize }),
    [tipo, termo, page, pageSize],
  );
  const excluir = (a: Abreviacao) => exc.pedir({
    alvo: `Abreviação “${a.palavra}”`,
    excluir: (corpo) => api.del(`/mapas/abreviacoes/${a.id}`, corpo),
    sucesso: 'Abreviação excluída.',
    depois: lista.reload,
  });
  const salvo = () => { setEditando(null); lista.reload(); };
  return (
    <div className="space-y-4">
      {exc.janela}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={busca} onChange={(v) => { setBusca(v); setPage(1); }} placeholder="Buscar abreviação..." />
        <select value={tipo} onChange={(e) => { setTipo(e.target.value as TipoAbreviacao | ''); setPage(1); }} aria-label="Tipo"
          className="min-h-11 rounded-control border border-black/10 bg-white px-3 py-2 text-sm md:min-h-0">
          <option value="">Todos os tipos</option>
          {TIPOS.map((t) => <option key={t} value={t}>{TIPO_ABREVIACAO[t].rotulo}</option>)}
        </select>
        <Button variant="primary" className="px-4 py-2 text-sm" onClick={() => setEditando(editando === 'novo' ? null : 'novo')}>Adicionar abreviação</Button>
      </div>
      {editando === 'novo' && <EditarAbreviacao item={null} onCancelar={() => setEditando(null)} onSalvo={salvo} />}
      {lista.error ? <ErrorState error={lista.error} onRetry={lista.reload} /> : (
        <Tabela cabecalho={['Abreviação', 'Quer dizer', 'Tipo', '']}
          isVazio={!lista.loading && lista.data?.itens.length === 0} vazio="Nenhuma abreviação encontrada."
          carregando={lista.loading && !lista.data}
          rodape={lista.data?.paginacao && lista.data.paginacao.total > 0 && <Pagination page={page} pageSize={pageSize} total={lista.data.paginacao.total} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}>
          {lista.data?.itens.map((a) => editando === a.id ? (
            <tr key={a.id}><td colSpan={4} className="p-3"><EditarAbreviacao item={a} onCancelar={() => setEditando(null)} onSalvo={salvo} /></td></tr>
          ) : (
            <tr key={a.id}>
              <td className="px-4 py-3"><span className="font-mono font-extrabold">{a.palavra}</span><Quando m={a} /></td>
              <td className="px-4">{a.expansao || <span className="text-muted">—</span>}</td>
              <td className="px-4"><span title={TIPO_ABREVIACAO[a.tipo]?.ajuda}>{TIPO_ABREVIACAO[a.tipo]?.rotulo ?? a.tipo}</span></td>
              <td className="px-4 py-1 text-right">
                <MenuLinha rotulo={`Ações da abreviação ${a.palavra}`} itens={[
                  { rotulo: 'Editar', onSelect: () => setEditando(a.id) },
                  ...(exc.pode ? [{ rotulo: 'Excluir', perigo: true, onSelect: () => excluir(a) }] : []),
                ]} />
              </td>
            </tr>
          ))}
        </Tabela>
      )}
    </div>
  );
}

function EditarAbreviacao({ item, onCancelar, onSalvo }: { item: Abreviacao | null; onCancelar: () => void; onSalvo: () => void }) {
  const toast = useToast();
  const [palavra, setPalavra] = useState(item?.palavra ?? '');
  const [expansao, setExpansao] = useState(item?.expansao ?? '');
  const [tipo, setTipo] = useState<TipoAbreviacao>(item?.tipo ?? 'expandir');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!palavra.trim()) { setErro('Digite a abreviação.'); return; }
    if (tipo === 'expandir' && !expansao.trim()) { setErro('Diga o que a abreviação quer dizer.'); return; }
    setSalvando(true);
    setErro('');
    const corpo = { palavra: palavra.trim(), expansao: expansao.trim() || null, tipo };
    try {
      if (item) await api.put(`/mapas/abreviacoes/${item.id}`, corpo);
      else await api.post('/mapas/abreviacoes', corpo);
      toast(item ? 'Abreviação salva.' : 'Abreviação adicionada.');
      onSalvo();
    } catch (err) {
      setErro(errorMessage(err));
      setSalvando(false);
    }
  };
  return (
    <form onSubmit={salvar} aria-label={item ? `Editar a abreviação ${item.palavra}` : 'Nova abreviação'} className="grid gap-3 rounded-box bg-surface p-3 md:grid-cols-3">
      <label className="grid gap-1.5 text-sm text-muted">Abreviação
        <input value={palavra} onChange={(e) => setPalavra(e.target.value)} maxLength={40} placeholder="Ex.: RP." className={campo} />
      </label>
      <label className="grid gap-1.5 text-sm text-muted">Quer dizer
        <input value={expansao} onChange={(e) => setExpansao(e.target.value)} maxLength={80} placeholder="Ex.: Fralda Geriátrica" className={campo} />
      </label>
      <label className="grid gap-1.5 text-sm text-muted">Tipo
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAbreviacao)} className={campo}>
          {TIPOS.map((t) => <option key={t} value={t}>{TIPO_ABREVIACAO[t].rotulo}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted md:col-span-3">{TIPO_ABREVIACAO[tipo].ajuda}</p>
      {erro && <small role="alert" className="text-accent md:col-span-3">{erro}</small>}
      <div className="flex gap-2 md:col-span-3">
        <Button type="submit" variant="primary" className="px-4 py-2 text-sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}
