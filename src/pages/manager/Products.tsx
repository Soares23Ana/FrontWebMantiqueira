import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError, errorMessage, fetchAllPages, fotoProduto, temFoto } from '../../api/client';
import { useExclusao } from '../../components/manager/ConfirmarExclusao';
import { ROTA_EXCLUIR_PRODUTO, ROTA_FOTO_PRODUTO } from '../../utils/exclusao';
import type { Query } from '../../api/client';
import Availability from '../../components/Availability';
import Button from '../../components/Button';
import Field, { SelectField, TextAreaField } from '../../components/Field';
import Icon from '../../components/Icon';
import UnderlineTabs from '../../components/manager/UnderlineTabs';
import IconButton from '../../components/manager/IconButton';
import Modal from '../../components/manager/Modal';
import Pagination from '../../components/manager/Pagination';
import ManagerFilterBar, { MenuAcoes, SELECT_BARRA } from '../../components/manager/ManagerFilterBar';
import TableCard from '../../components/manager/TableCard';
import Toggle from '../../components/manager/Toggle';
import ToggleSalvando, { SeloInativo } from '../../components/manager/ToggleSalvando';
import { useAcao } from '../../hooks/useAcao';
import BulkPhotosModal from './BulkPhotosModal';
import { ErrorState, FormError, Loading } from '../../components/State';
import { useToast } from '../../context/ToastContext';
import { useApi, useDebounced } from '../../hooks/useApi';
import { downloadCsv } from '../../utils/csv';
import { formatDateTime } from '../../utils/format';
import type { Categoria, Marca, Movimentacao, Paginacao, Produto, ProdutoSemFoto } from '../../types';
import { nomeDe } from '../../utils/importacao';
import { useManager } from './ManagerLayout';
import Taxonomies from './Taxonomies';

const dispOptions = ['Todos', 'Disponível', 'Últimas unidades', 'Indisponível'] as const;
const dispValue: Record<(typeof dispOptions)[number], string> = {
  Todos: '', Disponível: 'disponivel', 'Últimas unidades': 'ultimas_unidades', Indisponível: 'indisponivel',
};

const ABAS = ['Produtos', 'Categorias e marcas'] as const;
type Aba = (typeof ABAS)[number];

export default function Products() {
  const [tab, setTab] = useState<Aba>('Produtos');
  const tabs = <UnderlineTabs tabs={ABAS} value={tab} onChange={setTab} label="Seção" panelId="painel-produtos" />;
  if (tab === 'Produtos') return <ProductList tabs={tabs} />;
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold text-ink">Produtos</h2>
      {tabs}
      <div role="tabpanel" id="painel-produtos" aria-labelledby="aba-1"><Taxonomies /></div>
    </div>
  );
}

// Regra única de "estoque baixo", a mesma do selo do menu (back: painelControlador.js, ESTOQUE_BAIXO):
// produto ativo com estoque atual menor ou igual ao estoque mínimo.
const estoqueBaixo = (p: Produto) => !!p.ativo && p.estoque !== undefined && p.estoque_minimo !== undefined && p.estoque <= p.estoque_minimo;

type Cartao = 'semFoto' | 'semCategoria';
type Atencao = 'todos' | 'repor' | Cartao;
// ?atencao= dos avisos do sino e da importação: repor (estoque baixo), sem_foto e sem_categoria.
const CARTAO_DA_URL: Record<string, Cartao> = { sem_foto: 'semFoto', sem_categoria: 'semCategoria' };

/** Selo discreto "Sem foto" das tabelas do gestor. */
export function SeloSemFoto() {
  return <span className="inline-block whitespace-nowrap rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Sem foto</span>;
}

function ProductList({ tabs }: { tabs: ReactNode }) {
  const toast = useToast();
  const { refreshCounters } = useManager();
  const [params, setParams] = useSearchParams();
  // ?atencao=repor (aviso "Estoque baixo" do sino) liga o chip "Repor estoque", que usa a mesma regra de ?disponibilidade=ultimas_unidades.
  const atencao = params.get('atencao') ?? '';
  const repor = atencao === 'repor';
  const cartaoUrl = CARTAO_DA_URL[atencao] ?? null;
  const initialDisp = repor ? 'Últimas unidades'
    : (Object.keys(dispValue) as (keyof typeof dispValue)[]).find((k) => dispValue[k] === params.get('disponibilidade')) ?? 'Todos';
  // O estado dos filtros também fica na URL (?busca, ?categoria, ?disponibilidade, ?inativos=nao, ?ordenar, ?atencao).
  const [search, setSearch] = useState(params.get('busca') ?? '');
  const [disp, setDisp] = useState<(typeof dispOptions)[number]>(initialDisp);
  const [categoria, setCategoria] = useState(params.get('categoria') ?? '');
  const [inativos, setInativos] = useState(params.get('inativos') !== 'nao');
  const [ordenar, setOrdenar] = useState(params.get('ordenar') ?? 'nome');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [cartao, setCartao] = useState<Cartao | null>(cartaoUrl);
  // Já estava nesta tela e veio de novo pelo aviso: liga o filtro sem precisar recarregar.
  useEffect(() => {
    if (repor) {
      setCartao(null);
      setDisp('Últimas unidades');
      setPage(1);
    } else if (cartaoUrl) {
      setCartao(cartaoUrl);
      setDisp('Todos');
      setPage(1);
    }
  }, [repor, cartaoUrl]);
  const busca = useDebounced(search.trim());
  const categorias = useApi(() => api.get<{ categorias: Categoria[] }>('/categorias', { incluir_inativos: true }), []);
  const marcas = useApi(() => api.get<{ marcas: Marca[] }>('/marcas', { incluir_inativos: true }), []);

  // "Estoque baixo" é o cartão e também o chip "Últimas unidades": os dois usam a mesma regra do selo do menu.
  const baixo = cartao === null && disp === 'Últimas unidades';
  const mostrarInativos = inativos;
  // "Sem foto" e "Sem categoria" são filtros da API (sem_foto=true / sem_categoria=true).
  const filtros = {
    busca, categoria, disponibilidade: dispValue[disp], incluir_inativos: mostrarInativos || undefined, ordenar,
    sem_foto: cartao === 'semFoto' || undefined, sem_categoria: cartao === 'semCategoria' || undefined,
  };
  // Contagem do catálogo, sem filtros: todos os cadastrados e os ativos (os que aparecem no site agora).
  const totalTodos = useApi(() => api.get<{ paginacao: Paginacao }>('/produtos', { incluir_inativos: true, pagina: 1, limite: 1 }), []);
  const totalAtivos = useApi(() => api.get<{ paginacao: Paginacao }>('/produtos', { pagina: 1, limite: 1 }), []);
  // Contagens dos chips "Sem foto" e "Sem categoria" (todo o catálogo, inclusive inativos).
  const totalSemFoto = useApi(() => api.get<{ paginacao: Paginacao }>('/produtos', { incluir_inativos: true, sem_foto: true, pagina: 1, limite: 1 }), []);
  const totalSemCategoria = useApi(() => api.get<{ paginacao: Paginacao }>('/produtos', { incluir_inativos: true, sem_categoria: true, pagina: 1, limite: 1 }), []);
  // A API não tem a regra do selo de estoque baixo: esse filtro vem da lista completa do catálogo.
  const catalogo = useApi(() => fetchAllPages<Produto>('/produtos', 'produtos', { incluir_inativos: true }), []);
  const local = baixo;
  const lista = useApi(
    () => api.get<{ produtos: Produto[]; paginacao: Paginacao }>('/produtos', { ...filtros, pagina: page, limite: pageSize }),
    [busca, categoria, disp, mostrarInativos, ordenar, page, pageSize, cartao],
    !local,
  );
  const nTodos = totalTodos.data?.paginacao.total;
  const nAtivos = totalAtivos.data?.paginacao.total;
  const nInativos = nTodos !== undefined && nAtivos !== undefined ? nTodos - nAtivos : undefined;
  const nBaixo = catalogo.data ? catalogo.data.filter(estoqueBaixo).length : undefined;
  const nSemFoto = totalSemFoto.data?.paginacao.total;
  const nSemCategoria = totalSemCategoria.data?.paginacao.total;

  const [editing, setEditing] = useState<Produto | 'novo' | null>(null);
  const [stockOf, setStockOf] = useState<Produto | null>(null);
  const [stockFoco, setStockFoco] = useState<'ajuste' | 'historico'>('ajuste');
  const [bulkOpen, setBulkOpen] = useState(false);

  const resetPage = () => setPage(1);
  const termo = busca.toLowerCase();
  const naBusca = (p: Produto) => !termo || [p.nome, p.sku, p.marca?.nome ?? '', p.codigo_barras ?? ''].some((t) => t.toLowerCase().includes(termo));
  const naCategoria = (p: Produto) => !categoria || [p.categoria, p.subcategoria].some((c) => c && c.slug === categoria);
  const regraLocal = estoqueBaixo;
  const ordem = (a: Produto, b: Produto) => {
    if (ordenar === 'estoque') return (a.estoque ?? 0) - (b.estoque ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR');
    if (ordenar === 'estoque_desc') return (b.estoque ?? 0) - (a.estoque ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR');
    if (ordenar === 'recentes') return b.id_produto - a.id_produto;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  };
  const filtradosLocal = local ? (catalogo.data ?? []).filter((p) => regraLocal(p) && naBusca(p) && naCategoria(p)).sort(ordem) : [];
  const linhas = local ? filtradosLocal.slice((page - 1) * pageSize, page * pageSize) : lista.data?.produtos;
  const totalLinhas = local ? filtradosLocal.length : lista.data?.paginacao.total;
  const carregando = local ? catalogo.loading && !catalogo.data : lista.loading;
  const pronto = local ? Boolean(catalogo.data) : Boolean(lista.data);
  const vazio = cartao === 'semFoto' ? 'Nenhum produto sem foto com esses filtros.'
    : cartao === 'semCategoria' ? 'Nenhum produto sem categoria com esses filtros.'
      : baixo ? 'Nenhum produto com estoque baixo com esses filtros.' : 'Nenhum produto encontrado.';

  // Chips de atenção: uma opção por vez. "Repor estoque" é o mesmo filtro de "Últimas unidades" no Estoque.
  const atencaoAtual: Atencao = cartao ?? (baixo ? 'repor' : 'todos');
  const escolherAtencao = (v: Atencao) => {
    const alvo = v === atencaoAtual ? 'todos' : v; // clicar de novo no chip ligado volta para "Todos"
    if (alvo === 'todos') { setCartao(null); if (disp === 'Últimas unidades') setDisp('Todos'); }
    else if (alvo === 'repor') { setCartao(null); setDisp('Últimas unidades'); }
    else { setCartao(alvo); setDisp('Todos'); }
    resetPage();
  };

  // Escreve os filtros na URL (sem criar histórico): dá para recarregar ou mandar o link com a lista já filtrada.
  useEffect(() => {
    const p = new URLSearchParams();
    const at = cartao === 'semFoto' ? 'sem_foto' : cartao === 'semCategoria' ? 'sem_categoria' : baixo ? 'repor' : '';
    if (at) p.set('atencao', at);
    if (busca) p.set('busca', busca);
    if (categoria) p.set('categoria', categoria);
    if (cartao === null && (disp === 'Disponível' || disp === 'Indisponível')) p.set('disponibilidade', dispValue[disp]);
    if (!inativos) p.set('inativos', 'nao');
    if (ordenar !== 'nome') p.set('ordenar', ordenar);
    if (p.toString() !== params.toString()) setParams(p, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, categoria, disp, inativos, ordenar, cartao]);

  // Popover "Filtros": a pessoa mexe num rascunho e só "Aplicar" muda a lista.
  const estoqueAtual = cartao === null ? disp : 'Todos';
  const [rascunho, setRascunho] = useState({ categoria, disp: estoqueAtual, inativos });
  const aplicarFiltros = () => {
    setCategoria(rascunho.categoria);
    if (rascunho.disp !== estoqueAtual) { setCartao(null); setDisp(rascunho.disp); }
    setInativos(rascunho.inativos);
    resetPage();
  };
  const limparPopover = () => {
    setCategoria('');
    if (cartao === null) setDisp('Todos');
    setInativos(true);
    resetPage();
  };
  const limparTudo = () => {
    setSearch(''); setCategoria(''); setCartao(null); setDisp('Todos'); setInativos(true); resetPage();
  };
  const estoqueFiltro = cartao === null && (disp === 'Disponível' || disp === 'Indisponível');
  const nFiltros = (categoria ? 1 : 0) + (estoqueFiltro ? 1 : 0) + (inativos ? 0 : 1);
  const nomeCategoria = categorias.data?.categorias.find((c) => c.slug === categoria)?.nome ?? categoria;
  const etiquetas = [
    ...(busca ? [{ id: 'busca', rotulo: `Busca: “${busca}”`, onRemover: () => { setSearch(''); resetPage(); } }] : []),
    ...(categoria ? [{ id: 'categoria', rotulo: `Categoria: ${nomeCategoria}`, onRemover: () => { setCategoria(''); resetPage(); } }] : []),
    ...(estoqueFiltro ? [{ id: 'estoque', rotulo: `Estoque: ${disp.toLowerCase()}`, onRemover: () => { setDisp('Todos'); resetPage(); } }] : []),
    ...(!inativos ? [{ id: 'inativos', rotulo: 'Oculta inativos', onRemover: () => { setInativos(true); resetPage(); } }] : []),
  ];
  const filtrando = nFiltros > 0 || !!busca || atencaoAtual !== 'todos';

  // Lista dos produtos sem foto (GET /produtos/sem-foto): a empresa nomeia cada foto do ZIP com o SKU ou o código de barras.
  const baixarSemFoto = async () => {
    try {
      const todos = await fetchAllPages<ProdutoSemFoto>('/produtos/sem-foto', 'produtos');
      downloadCsv('produtos-sem-foto.csv', ['SKU', 'Código de barras', 'Nome', 'Marca', 'Categoria', 'Subcategoria'],
        todos.map((p) => [p.sku, p.codigo_barras ?? '', p.nome, nomeDe(p.marca), nomeDe(p.categoria), nomeDe(p.subcategoria)]));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const changed = () => {
    lista.reload();
    catalogo.reload();
    totalSemFoto.reload();
    totalSemCategoria.reload();
    totalTodos.reload();
    totalAtivos.reload();
    refreshCounters();
  };

  // Chave "Ativo": muda na hora e a linha fica na lista (esmaecida, com "Inativo") mesmo que não combine mais com o filtro;
  // some só ao recarregar, trocar o filtro ou a página. Só os contadores são recarregados.
  const acao = useAcao();
  const marcarAtivo = (id: number, ativo: boolean) => {
    const troca = (p: Produto) => (p.id_produto === id ? { ...p, ativo } : p);
    lista.setData((d) => d && { ...d, produtos: d.produtos.map(troca) });
    catalogo.setData((d) => d && d.map(troca));
  };
  const toggleActive = (p: Produto, ativo: boolean): void => {
    void acao.executar(`produto-${p.id_produto}`, {
      aplicar: () => marcarAtivo(p.id_produto, ativo),
      reverter: () => marcarAtivo(p.id_produto, !ativo),
      chamada: () => api.patch(`/produtos/${p.id_produto}`, { ativo }),
      sucesso: ativo ? 'Produto ativado' : 'Produto desativado',
      desfazer: () => toggleActive(p, !ativo),
      depois: () => { totalTodos.reload(); totalAtivos.reload(); refreshCounters(); },
    });
  };

  // CSV do catálogo sem preço (decisão do projeto: nada financeiro no sistema).
  const exportCsv = async (arquivo = 'produtos.csv', query: Query = filtros, usarLocal = local) => {
    try {
      const todos = usarLocal ? filtradosLocal : await fetchAllPages<Produto>('/produtos', 'produtos', query);
      downloadCsv(arquivo, ['SKU', 'Produto', 'Categoria', 'Marca', 'Estoque', 'Estoque mínimo', 'Múltiplo de venda', 'Ativo'],
        todos.map((p) => [p.sku, p.nome, [p.categoria?.nome, p.subcategoria?.nome].filter(Boolean).join(' / '), p.marca?.nome ?? '', p.estoque ?? '', p.estoque_minimo ?? '', p.multiplo_venda, p.ativo ? 'Sim' : 'Não']));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
  const secundario = `inline-flex items-center gap-1 rounded-control px-3 py-2 text-sm font-medium text-ink/80 transition hover:bg-black/5 ${foco}`;
  const ajuda = baixo ? 'Mostrando produtos com estoque no mínimo ou abaixo'
    : cartao === 'semFoto' ? 'Mostrando produtos sem imagem'
      : cartao === 'semCategoria' ? 'Mostrando produtos sem categoria' : null;
  const plural = (n: number) => (n === 1 ? 'produto' : 'produtos');
  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold text-ink">Produtos</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={secundario} onClick={() => setBulkOpen(true)}><Icon name="upload" className="h-4 w-4" />Fotos em lote</button>
            <Button variant="accent" className={foco} onClick={() => setEditing('novo')}><Icon name="plus" className="mr-1 inline h-5 w-5 align-text-bottom" />Novo produto</Button>
          </div>
        </div>

        {tabs}

        <div role="tabpanel" id="painel-produtos" aria-labelledby="aba-0" className="space-y-4">
          <ManagerFilterBar<Atencao>
            busca={{
              valor: search, onChange: (v) => { setSearch(v); resetPage(); },
              placeholder: 'Buscar por nome, SKU ou código de barras', placeholderCurto: 'Buscar produto, SKU ou EAN',
            }}
            filtros={{
              ativos: nFiltros,
              onAbrir: () => setRascunho({ categoria, disp: estoqueAtual, inativos }),
              onAplicar: aplicarFiltros,
              onLimpar: limparPopover,
              conteudo: (
                <>
                  <label className="block text-sm font-medium text-ink">Categoria
                    <select value={rascunho.categoria} onChange={(e) => setRascunho({ ...rascunho, categoria: e.target.value })} aria-label="Categoria" className={`${SELECT_BARRA} mt-1 w-full`}>
                      <option value="">Todas as categorias</option>
                      {categorias.data?.categorias.map((c) => <option key={c.id_categoria} value={c.slug}>{c.nome}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-ink">Estoque
                    <select value={rascunho.disp} onChange={(e) => setRascunho({ ...rascunho, disp: e.target.value as (typeof dispOptions)[number] })} aria-label="Estoque" className={`${SELECT_BARRA} mt-1 w-full`}>
                      {dispOptions.map((o) => <option key={o} value={o}>{o === 'Todos' ? 'Todos os estoques' : o}</option>)}
                    </select>
                  </label>
                  <label className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap text-sm">
                    <Toggle checked={rascunho.inativos} label="Mostrar inativos" onChange={(v) => setRascunho({ ...rascunho, inativos: v })} />
                    Mostrar inativos
                  </label>
                </>
              ),
            }}
            ordenacao={(
              <select value={ordenar} onChange={(e) => setOrdenar(e.target.value)} aria-label="Ordenar" className={`${SELECT_BARRA} w-full md:w-auto`}>
                <option value="nome">Nome (A–Z)</option>
                <option value="estoque">Menor estoque</option>
                <option value="estoque_desc">Maior estoque</option>
                <option value="recentes">Mais recentes</option>
              </select>
            )}
            acoes={(
              <MenuAcoes rotulo="Exportar" icone="download" itens={[
                { rotulo: 'Lista completa (filtros atuais)', onSelect: () => exportCsv() },
                { rotulo: 'Produtos sem foto', onSelect: baixarSemFoto },
                { rotulo: 'Produtos sem categoria', onSelect: () => exportCsv('produtos-sem-categoria.csv', { incluir_inativos: true, sem_categoria: true }, false) },
              ]} />
            )}
            atencao={{
              rotulo: 'Atenção',
              valor: atencaoAtual,
              onChange: escolherAtencao,
              opcoes: [
                { valor: 'todos', rotulo: 'Todos', total: nTodos },
                { valor: 'repor', rotulo: 'Repor estoque', total: nBaixo, cor: 'bg-amber-500' },
                { valor: 'semFoto', rotulo: 'Sem foto', total: nSemFoto, cor: 'bg-red-600' },
                { valor: 'semCategoria', rotulo: 'Sem categoria', total: nSemCategoria, cor: 'bg-amber-500' },
              ],
            }}
            resumo={totalLinhas !== undefined && nTodos !== undefined && (
              <>
                <p role="status" className="text-muted">
                  <b className="text-ink">{filtrando ? `${totalLinhas} de ${nTodos}` : totalLinhas}</b> {plural(filtrando ? nTodos : totalLinhas)}
                  {!!nInativos && ` · ${nInativos} ${nInativos === 1 ? 'inativo' : 'inativos'}`}
                </p>
                {ajuda && <span className="text-xs text-muted">{ajuda}</span>}
              </>
            )}
            etiquetas={etiquetas}
            onLimparFiltros={limparTudo}
          />

      {lista.error ? <ErrorState error={lista.error} onRetry={lista.reload} /> : (
        <TableCard headers={['Produto', 'SKU', 'Categoria / marca', 'Estoque', 'Ações', 'Ativo']}
          isEmpty={!carregando && linhas?.length === 0} empty={vazio}
          footer={pronto && totalLinhas !== undefined && <Pagination page={page} pageSize={pageSize} total={totalLinhas} onPageChange={setPage}
            onPageSizeChange={(s) => { setPageSize(s); resetPage(); }} />}>
          {carregando && <tr><td colSpan={6}><Loading className="py-8" /></td></tr>}
          {!carregando && linhas?.map((p) => (
            <tr key={p.id_produto} className={`transition hover:bg-surface/60 ${p.ativo ? '' : 'opacity-60'}`}>
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <img src={fotoProduto(p)} alt="" className="h-12 w-12 shrink-0 rounded-box bg-surface object-contain foto-produto" />
                  <span className="max-w-64">
                    <span className="block font-medium">{p.nome}{!p.ativo && <SeloInativo />}</span>
                    {!temFoto(p) && <SeloSemFoto />}
                  </span>
                </div>
              </td>
              <td className="whitespace-nowrap px-4 text-sm text-muted">
                {p.sku}
                {p.codigo_barras && <span className="block text-xs">EAN {p.codigo_barras}</span>}
              </td>
              <td className="px-4 text-sm">{p.categoria?.nome ?? '—'}{p.subcategoria ? ` / ${p.subcategoria.nome}` : ''}<span className="block text-muted">{p.marca?.nome ?? '—'}</span></td>
              <td className="whitespace-nowrap px-4 text-sm">
                <p className="font-extrabold">{p.estoque} <span className="font-normal text-muted">/ mín. {p.estoque_minimo}</span></p>
                <Availability value={p.disponibilidade} className="whitespace-nowrap" />
                {p.multiplo_venda > 1 && <p className="text-xs text-muted">Múltiplo {p.multiplo_venda}</p>}
              </td>
              <td className="px-4">
                <div className="flex">
                  <IconButton icon="edit" label={`Editar ${p.nome}`} title="Editar produto" onClick={() => setEditing(p)} />
                  <IconButton icon="box" label={`Ajustar estoque de ${p.nome}`} title="Ajustar estoque" onClick={() => { setStockFoco('ajuste'); setStockOf(p); }} />
                  <IconButton icon="history" label={`Ver histórico de estoque de ${p.nome}`} title="Histórico de estoque" onClick={() => { setStockFoco('historico'); setStockOf(p); }} />
                </div>
              </td>
              <td className="px-4"><ToggleSalvando checked={!!p.ativo} label={`Ativar ${p.nome}`} estado={acao.estado(`produto-${p.id_produto}`)} onChange={(v) => toggleActive(p, v)} /></td>
            </tr>
          ))}
        </TableCard>
      )}
        </div>
      </div>

      {editing && (
        <ProductFormModal product={editing === 'novo' ? null : editing} categorias={categorias.data?.categorias ?? []} marcas={marcas.data?.marcas ?? []}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); changed(); }} />
      )}
      {bulkOpen && <BulkPhotosModal onClose={() => setBulkOpen(false)} onDone={changed} />}
      {stockOf && <StockModal product={stockOf} foco={stockFoco} onClose={() => setStockOf(null)} onSaved={changed} />}
    </>
  );
}

function ProductFormModal({ product, categorias, marcas, onClose, onSaved }: {
  product: Produto | null; categorias: Categoria[]; marcas: Marca[]; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    sku: product?.sku ?? '',
    codigo_barras: product?.codigo_barras ?? '',
    nome: product?.nome ?? '',
    descricao: product?.descricao ?? '',
    destaques: (product?.destaques ?? []).join('\n'),
    // O produto aponta para a subcategoria quando houver, senão para a categoria principal.
    id_categoria: String(product?.subcategoria?.id_categoria ?? product?.categoria?.id_categoria ?? ''),
    id_marca: product?.marca?.id_marca ? String(product.marca.id_marca) : '',
    estoque_minimo: String(product?.estoque_minimo ?? 10),
    multiplo_venda: String(product?.multiplo_venda ?? 1),
    ativo: product?.ativo ?? true,
    quantidade_estoque: '0',
  });
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState(fotoProduto(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)) return setErrors({ ...errors, imagem: 'Use JPEG, PNG, WEBP ou GIF.' });
    if (f.size > 5 * 1024 * 1024) return setErrors({ ...errors, imagem: 'A imagem deve ter até 5 MB.' });
    setErrors({ ...errors, imagem: '', imagem_link: '' });
    setFile(f);
    setLink(''); // vale só um: o arquivo ou o link
    setPreview(URL.createObjectURL(f));
  };

  const onLink = (e: ChangeEvent<HTMLInputElement>) => {
    setLink(e.target.value);
    setErrors({ ...errors, imagem_link: '' });
    if (e.target.value && file) { setFile(null); setPreview(fotoProduto(product)); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const linkLimpo = link.trim();
    if (linkLimpo && !/^https?:\/\//i.test(linkLimpo)) {
      setErrors({ imagem_link: 'O endereço deve começar com http:// ou https://.' });
      return;
    }
    const ean = form.codigo_barras.trim();
    if (ean && !/^\d{8,14}$/.test(ean)) {
      setErrors({ codigo_barras: 'Use só números, de 8 a 14 dígitos.' });
      return;
    }
    setSaving(true);
    setErrors({});
    setFormError('');
    const body: Record<string, unknown> = {
      sku: form.sku.trim(),
      codigo_barras: ean || null,
      nome: form.nome.trim(),
      descricao: form.descricao.trim() || null,
      destaques: form.destaques.split('\n').map((d) => d.trim()).filter(Boolean),
      id_categoria: form.id_categoria ? Number(form.id_categoria) : null,
      id_marca: form.id_marca ? Number(form.id_marca) : null,
      estoque_minimo: Number(form.estoque_minimo),
      multiplo_venda: Number(form.multiplo_venda),
      ativo: form.ativo,
    };
    let id = product?.id_produto;
    try {
      if (product) {
        await api.patch(`/produtos/${id}`, body);
      } else {
        const r = await api.post<{ id_produto: number }>('/produtos', { ...body, quantidade_estoque: Number(form.quantidade_estoque) || 0 });
        id = r.id_produto;
      }
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setFormError(errorMessage(err));
      setSaving(false);
      return;
    }
    // O produto já foi gravado. Se a foto falhar num produto NOVO, não dá para deixar o modal aberto:
    // um segundo "Salvar" tentaria criar o produto de novo e daria erro de SKU duplicado.
    try {
      if (file && id) {
        const fd = new FormData();
        fd.append('imagem', file);
        await api.post(`/produtos/${id}/imagem`, fd);
      } else if (linkLimpo && id) {
        await api.post(`/produtos/${id}/imagem/link`, { url: linkLimpo });
      }
      toast(product ? 'Produto atualizado.' : 'Produto cadastrado.');
      onSaved();
    } catch (err) {
      if (!product) {
        toast(`Produto cadastrado, mas a imagem não foi enviada: ${errorMessage(err)} Você pode tentar de novo editando o produto.`, 'error');
        onSaved();
      } else {
        setErrors({ imagem_link: linkLimpo ? errorMessage(err) : '', imagem: linkLimpo ? '' : errorMessage(err) });
        setFormError('Os dados foram salvos, mas a imagem não foi enviada.');
      }
    } finally {
      setSaving(false);
    }
  };

  // Exclusões com a senha: a foto (volta a imagem padrão) e o produto inteiro, este só quando o back permitir.
  // "Desativar" continua sendo a chave "Ativo" e não pede senha.
  const exc = useExclusao();
  const removerFoto = () => product && exc.pedir({
    alvo: `Foto de “${product.nome}”`,
    descricao: 'O produto passa a mostrar a imagem padrão.',
    acao: 'Remover foto',
    excluir: (corpo) => api.del(ROTA_FOTO_PRODUTO(product.id_produto), corpo),
    sucesso: 'Foto removida.',
    depois: onSaved,
  });
  const excluirProduto = () => product && exc.pedir({
    alvo: `Produto “${product.nome}” (${product.sku})`,
    descricao: 'Só para produto que nunca entrou num pedido. Sai do catálogo de vez (com estoque, favoritos e foto) e não dá para desfazer. Para só tirar da vitrine, desligue "Ativo".',
    acao: 'Excluir definitivamente',
    excluir: (corpo) => api.del(ROTA_EXCLUIR_PRODUTO(product.id_produto), corpo),
    sucesso: 'Produto excluído.',
    depois: onSaved,
  });

  return (
    <Modal title={product ? 'Editar produto' : 'Novo produto'} onClose={onClose} wide>
      {exc.janela}
      <form onSubmit={submit} noValidate>
        <FormError message={formError} />
        <div className="grid gap-x-4 sm:grid-cols-[160px_minmax(0,1fr)]">
          <div className="mt-3">
            <img src={preview} alt="" className="foto-produto h-36 w-full rounded-box bg-surface object-contain p-2" />
            <label className="mt-2 block cursor-pointer rounded-control bg-surface px-3 py-2 text-center text-sm font-medium hover:bg-black/10">
              Trocar imagem
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={onFile} />
            </label>
            {errors.imagem && <small className="block text-accent">{errors.imagem}</small>}
            {product && temFoto(product) && !file && !link.trim() && exc.pode && (
              <button type="button" onClick={removerFoto} aria-label={`Remover a foto de ${product.nome}`}
                className="mt-1 inline-flex min-h-11 w-full items-center justify-center text-sm font-extrabold text-accent hover:underline md:min-h-8">Remover foto</button>
            )}
          </div>
          <div>
            {/* Largura total da coluna dos campos: o link da imagem costuma ser comprido. */}
            <Field label="Ou cole o link da imagem" mandatory={false} type="url" inputMode="url" maxLength={2048} placeholder="https://exemplo.com/foto.jpg"
              value={link} onChange={onLink} error={errors.imagem_link} />
            <small className="block text-muted">Endereço que comece com http:// ou https://. Vale só um: o arquivo ou o link.</small>
            <div className="grid gap-x-4 sm:grid-cols-[140px_minmax(0,1fr)]">
              <Field label="SKU" value={form.sku} onChange={set('sku')} error={errors.sku} />
              <Field label="Nome" value={form.nome} onChange={set('nome')} error={errors.nome} />
            </div>
            <Field label="Código de barras (EAN)" mandatory={false} inputMode="numeric" maxLength={14} placeholder="Ex.: 7896007554560"
              value={form.codigo_barras} error={errors.codigo_barras}
              onChange={(e) => { setForm({ ...form, codigo_barras: e.target.value.replace(/\D/g, '') }); setErrors({ ...errors, codigo_barras: '' }); }} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <SelectField label="Categoria" mandatory={false} value={form.id_categoria} onChange={set('id_categoria')} error={errors.id_categoria}>
                <option value="">Sem categoria</option>
                {categorias.map((c) => c.subcategorias && c.subcategorias.length > 0 ? (
                  <optgroup key={c.id_categoria} label={`${c.nome}${c.ativo === false ? ' (inativa)' : ''}`}>
                    <option value={c.id_categoria}>{c.nome} (sem subcategoria)</option>
                    {c.subcategorias.map((s) => <option key={s.id_categoria} value={s.id_categoria}>{s.nome}{s.ativo === false ? ' (inativa)' : ''}</option>)}
                  </optgroup>
                ) : (
                  <option key={c.id_categoria} value={c.id_categoria}>{c.nome}{c.ativo === false ? ' (inativa)' : ''}</option>
                ))}
              </SelectField>
              <SelectField label="Marca" mandatory={false} value={form.id_marca} onChange={set('id_marca')} error={errors.id_marca}>
                <option value="">Sem marca</option>
                {marcas.map((m) => <option key={m.id_marca} value={m.id_marca}>{m.nome}{m.ativo === false ? ' (inativa)' : ''}</option>)}
              </SelectField>
            </div>
            {/* Textos crus do ERP, só para consulta: a categoria e a marca do site são os campos acima. */}
            {(product?.categoria_erp || product?.fabricante_erp) && (
              <dl aria-label="Dados do sistema da empresa" className="grid gap-x-4 gap-y-1 rounded-box bg-surface p-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Categoria no sistema da empresa</dt><dd className="font-medium">{product.categoria_erp || '—'}</dd></div>
                <div><dt className="text-xs text-muted">Fabricante no sistema da empresa</dt><dd className="font-medium">{product.fabricante_erp || '—'}</dd></div>
              </dl>
            )}
          </div>
        </div>
        <TextAreaField label="Descrição" value={form.descricao} onChange={set('descricao')} error={errors.descricao} />
        <TextAreaField label="Destaques (um por linha, até 10)" value={form.destaques} onChange={set('destaques')} error={errors.destaques} />
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Estoque mínimo" type="number" min={0} value={form.estoque_minimo} onChange={set('estoque_minimo')} error={errors.estoque_minimo} />
          <Field label="Múltiplo de venda" type="number" min={1} value={form.multiplo_venda} onChange={set('multiplo_venda')} error={errors.multiplo_venda} />
          {!product && <Field label="Estoque inicial" type="number" min={0} value={form.quantidade_estoque} onChange={set('quantidade_estoque')} error={errors.quantidade_estoque} />}
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <Toggle checked={form.ativo} label="Produto ativo" onChange={(v) => setForm({ ...form, ativo: v })} /> Ativo (aparece na vitrine)
        </label>
        {product && <p className="mt-3 text-sm text-muted">O estoque é alterado pelo botão de estoque, sempre com observação.</p>}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          {product && product.pode_excluir_definitivo !== false && exc.pode && (
            <button type="button" onClick={excluirProduto}
              className="mr-auto inline-flex min-h-11 items-center gap-1 rounded-cta px-3 text-sm font-extrabold text-accent hover:bg-accent/10">
              <Icon name="trash" className="h-4 w-4" />Excluir definitivamente
            </button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
        </div>
      </form>
    </Modal>
  );
}

const TIPO_MOV: Record<Movimentacao['tipo'], string> = { ajuste: 'Ajuste', pedido: 'Pedido', cancelamento: 'Cancelamento', importacao: 'Importação' };

const MODOS = ['Somar / subtrair', 'Definir valor'] as const;
// Mesma altura (h-11), borda, raio e padding nos dois campos do ajuste de estoque.
const CAMPO_ESTOQUE = 'campo h-11 w-full rounded-control border border-black/10 bg-white px-4 text-ink outline-none focus:border-brand';

function StockModal({ product, foco, onClose, onSaved }: { product: Produto; foco: 'ajuste' | 'historico'; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [estoque, setEstoque] = useState(product.estoque ?? 0);
  const [modo, setModo] = useState<(typeof MODOS)[number]>(MODOS[0]);
  const [valor, setValor] = useState('');
  const [observacao, setObservacao] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const movs = useApi(() => api.get<{ movimentacoes: Movimentacao[] }>(`/produtos/${product.id_produto}/movimentacoes`, { limite: 30 }), [product.id_produto]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(valor);
    const local: Record<string, string> = {};
    if (!valor || !Number.isInteger(n) || (modo === 'Somar / subtrair' && n === 0)) local[modo === 'Definir valor' ? 'quantidade' : 'ajuste'] = 'Informe um número inteiro.';
    if (observacao.trim().length < 3) local.observacao = 'A observação é obrigatória (3 a 500 caracteres).';
    setErrors(local);
    setFormError('');
    if (Object.keys(local).length) return;
    try {
      const r = await api.patch<{ produto: Produto }>(`/produtos/${product.id_produto}/estoque`,
        { ...(modo === 'Definir valor' ? { quantidade: n } : { ajuste: n }), observacao: observacao.trim() });
      setEstoque(r.produto.estoque ?? 0);
      setValor('');
      setObservacao('');
      toast('Estoque atualizado.');
      movs.reload();
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setFormError(errorMessage(err));
    }
  };

  const ultima = movs.data?.movimentacoes[0];

  // Textos de apoio do formulário e resultado previsto (só conta, sem chamada à API).
  const erroValor = errors.quantidade ?? errors.ajuste;
  const ajudaValor = modo === 'Definir valor' ? 'Informe a quantidade total que existe agora.' : 'Use -2 para tirar 2 unidades ou 24 para somar 24.';
  const numero = Number(valor);
  const valido = valor.trim() !== '' && Number.isInteger(numero) && (modo === 'Definir valor' || numero !== 0);
  const resultado = modo === 'Definir valor' ? numero : estoque + numero;
  const previsto = valido ? { valor: resultado, negativo: resultado < 0 } : null;

  const ajuste = (
    <form onSubmit={submit} noValidate className="mt-4 rounded-card border border-black/10 p-4">
      <h4 className="mb-2 font-extrabold">Ajustar estoque</h4>
      <FormError message={formError} />
      <div role="group" aria-label="Tipo de ajuste" className="inline-flex h-11 overflow-hidden rounded-control border border-black/10 bg-white">
        {MODOS.map((m) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)}
            className={`h-full px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${m !== MODOS[0] ? 'border-l border-black/10' : ''} ${modo === m ? 'bg-brand text-white' : 'text-ink hover:bg-black/5'}`}>
            {m}
          </button>
        ))}
      </div>
      <div className="mt-4 grid items-start gap-x-4 gap-y-4 sm:grid-cols-[170px_minmax(0,1fr)]">
        <div>
          <label htmlFor="estoque-valor" className="mb-1 block whitespace-nowrap text-sm text-muted">{modo === 'Definir valor' ? 'Novo valor' : 'Ajuste'} <b className="text-accent">*</b></label>
          <input id="estoque-valor" type="number" value={valor} onChange={(e) => setValor(e.target.value)} aria-invalid={!!erroValor}
            aria-describedby="estoque-valor-ajuda" className={CAMPO_ESTOQUE} />
          <div id="estoque-valor-ajuda" className="mt-1 min-h-10 text-xs leading-5">
            {erroValor ? <p role="alert" className="text-accent">{erroValor}</p> : <p className="text-muted">{ajudaValor}</p>}
            {previsto && (previsto.negativo
              ? <p className="text-amber-700">O resultado ficaria negativo.</p>
              : <p className="text-muted">Ficará com {previsto.valor} {previsto.valor === 1 ? 'unidade' : 'unidades'}</p>)}
          </div>
        </div>
        <div>
          <label htmlFor="estoque-obs" className="mb-1 block whitespace-nowrap text-sm text-muted">Observação <b className="text-accent">*</b></label>
          <input id="estoque-obs" type="text" placeholder="Ex.: avaria, contagem, chegada de mercadoria" maxLength={500} value={observacao}
            onChange={(e) => setObservacao(e.target.value)} aria-invalid={!!errors.observacao} aria-describedby="estoque-obs-ajuda" className={CAMPO_ESTOQUE} />
          <div id="estoque-obs-ajuda" className="mt-1 min-h-10 text-xs leading-5">
            {errors.observacao ? <p role="alert" className="text-accent">{errors.observacao}</p> : <p className="text-muted">Obrigatória, de 3 a 500 caracteres.</p>}
          </div>
        </div>
      </div>
      <div className="mt-4 flex sm:justify-end">
        <Button type="submit" variant="primary" className="h-11 w-full py-0 sm:w-auto">Salvar ajuste</Button>
      </div>
    </form>
  );

  const historico = (
    <section className="mt-4" aria-label="Histórico de estoque">
      <h4 className="mb-1 flex items-center gap-2 text-lg font-extrabold"><Icon name="history" className="h-5 w-5" />Histórico de estoque</h4>
      {ultima && (
        <p className="mb-3 rounded-box bg-brand/10 p-3 text-sm text-brand">
          Última alteração: <b>{formatDateTime(ultima.criado_em)}</b>{ultima.usuario ? <> por <b>{ultima.usuario.nome}</b></> : ' (automática)'} · {TIPO_MOV[ultima.tipo]}
        </p>
      )}
      {movs.loading && <Loading className="py-6" />}
      {movs.error && <ErrorState error={movs.error} onRetry={movs.reload} className="py-6" />}
      {movs.data?.movimentacoes.length === 0 && <p className="text-sm text-muted">Sem movimentações.</p>}
      <ul className="grid max-h-96 gap-2 overflow-y-auto">
        {movs.data?.movimentacoes.map((m) => (
          <li key={m.id_movimentacao} className="flex flex-wrap items-center gap-x-3 rounded-box bg-surface p-3 text-sm">
            <span className={`w-14 font-extrabold ${m.quantidade < 0 ? 'text-accent' : 'text-green-700'}`}>{m.quantidade > 0 ? '+' : ''}{m.quantidade}</span>
            <span className="flex-1">
              <b>{TIPO_MOV[m.tipo]}</b>{m.id_pedido ? ` · pedido #${m.id_pedido}` : ''} · {m.estoque_anterior} → {m.estoque_novo}
              {m.observacao && <span className="block text-muted">{m.observacao}</span>}
            </span>
            <span className="text-xs text-muted">{formatDateTime(m.criado_em)}{m.usuario ? ` · ${m.usuario.nome}` : ''}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <Modal title={foco === 'historico' ? 'Histórico de estoque' : 'Estoque'} onClose={onClose} wide>
      <p className="font-medium">{product.nome}</p>
      <p className="text-sm text-muted">SKU {product.sku} · mínimo {product.estoque_minimo}</p>
      <p className="my-4 text-4xl font-extrabold text-brand">{estoque} <span className="text-base font-medium text-muted">unidades</span></p>
      {foco === 'historico' ? <>{historico}{ajuste}</> : <>{ajuste}{historico}</>}
    </Modal>
  );
}
