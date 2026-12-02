import { useEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { api, errorMessage } from '../../../api/client';
import Button from '../../../components/Button';
import Icon from '../../../components/Icon';
import ChipFilter from '../../../components/manager/ChipFilter';
import Pagination from '../../../components/manager/Pagination';
import { ErrorState, FormError, Loading } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { useApi } from '../../../hooks/useApi';
import CategoriaPicker from '../../../components/manager/CategoriaPicker';
import { ACAO_LINHA, opcoesDeCategoria, planilhaTemCategoriaDoSite, rotuloOrigem, rotuloOrigemMarca, semAcento, SITUACAO_FOTO, textoDoErro, textoMarcasNovas, totalPendencias } from '../../../utils/importacao';
import type { OpcaoCategoria } from '../../../utils/importacao';
import type { Categoria, FiltroLinhas, ImportacaoCompleta, LinhaImportacao, Paginacao } from '../../../types';
import { AvisosImportacao, baixarRelatorio, PERGUNTA_CATEGORIA, PerguntaCategoria, reanalisar, Rodape } from './comum';
import { plural } from '../../../utils/plural';

const FILTROS = ['Todas', 'Novos', 'Atualizados', 'Com erro', 'Nome a revisar', 'Sem foto'] as const;
const FILTRO_API: Record<(typeof FILTROS)[number], FiltroLinhas> = {
  Todas: 'todas', Novos: 'novos', Atualizados: 'atualizados', 'Com erro': 'erros', 'Nome a revisar': 'nome_pendente', 'Sem foto': 'sem_foto',
};

interface Props {
  estado: ImportacaoCompleta;
  onAtualizado: (e: ImportacaoCompleta) => void;
  onAvancar: () => void;
  onDescartar: () => void;
  descartando: boolean;
}

// Passo 2: o que vai acontecer (nada foi gravado ainda).
export default function Previa({ estado, onAtualizado, onAvancar, onDescartar, descartando }: Props) {
  const toast = useToast();
  const r = estado.resumo;
  const pend = totalPendencias(estado);

  const relatorio = async () => {
    try { await baixarRelatorio(estado.id_importacao); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  // Semáforo: o que está certo, o que merece atenção e o que precisa de alguém. Os detalhes ficam recolhidos.
  const entram = (r?.novos ?? 0) + (r?.atualizados ?? 0) + (r?.inalterados ?? 0);
  const fotosZip = r?.fotos?.total_arquivos ? [
    `Do ZIP: ${plural(r.fotos.total_arquivos, 'arquivo', 'arquivos')}.`,
    r.fotos.ja_tem_foto > 0 ? `${r.fotos.ja_tem_foto} de produtos que já têm foto (não serão trocadas).` : '',
    r.fotos.sem_produto > 0 ? `${r.fotos.sem_produto} sem produto com esse código.` : '',
    r.fotos.formato_invalido > 0 ? `${r.fotos.formato_invalido} em formato não aceito${r.fotos.grande_demais ? `, ${r.fotos.grande_demais} delas grandes demais (mais de 5 MB)` : ''}.` : '',
    r.fotos.duplicadas > 0 ? `${plural(r.fotos.duplicadas, 'repetida', 'repetidas')} (valeu a primeira).` : '',
  ].filter(Boolean).join(' ') : '';
  const atencao: string[] = [
    r?.fotos?.produtos_sem_foto_apos ? `${plural(r.fotos.produtos_sem_foto_apos, 'produto ficará', 'produtos ficarão')} sem foto (entram com a imagem padrão)` : '',
    r?.produtos_sem_estoque_inicial ? `${plural(r.produtos_sem_estoque_inicial, 'produto novo entrará', 'produtos novos entrarão')} sem estoque, indisponíveis, até a planilha de estoque` : '',
    textoMarcasNovas(r),
    r?.categorias_criadas ? plural(r.categorias_criadas, 'categoria criada', 'categorias criadas') : '',
    r?.renomeados_por_sku_antigo ? `${r.renomeados_por_sku_antigo === 1 ? '1 produto troca' : `${plural(r.renomeados_por_sku_antigo, 'produto', 'produtos')} trocam`} de código (SKU antigo informado na planilha)` : '',
    estado.colunas_ignoradas?.length ? `Colunas que o site não usa (foram ignoradas): ${estado.colunas_ignoradas.join(', ')}` : '',
    fotosZip,
  ].filter(Boolean);
  const nErros = r?.com_erro ?? estado.erros?.length ?? 0;
  const precisa = nErros + pend;
  const p = estado.pendencias;

  return (
    <section aria-labelledby="titulo-previa" className="space-y-6 rounded-card border border-black/10 bg-white p-5">
      <div>
        <h3 id="titulo-previa" className="text-lg font-extrabold">2. Conferir</h3>
        <p className="mt-1 text-sm text-muted"><b>Nada foi gravado ainda.</b></p>
      </div>

      {estado.interpretacao_categoria === 'ambigua' && (
        <PerguntaCategoria estado={estado} onAtualizado={onAtualizado} pergunta={PERGUNTA_CATEGORIA} />
      )}

      <Semaforo grupos={[
        {
          tom: 'ok', titulo: 'Tudo certo', n: entram,
          conteudo: (
            <ul className="grid gap-1">
              <li>{plural(r?.novos ?? 0, 'produto novo', 'produtos novos')}</li>
              <li>{plural(r?.atualizados ?? 0, 'atualizado', 'atualizados')}</li>
              <li>{r?.inalterados ?? 0} sem mudança</li>
              <li>{plural(r?.fotos?.casadas ?? 0, 'foto encontrada', 'fotos encontradas')}</li>
            </ul>
          ),
        },
        {
          tom: 'atencao', titulo: 'Atenção', n: atencao.length + (estado.avisos?.length ?? 0),
          conteudo: (
            <div className="space-y-2">
              {atencao.length > 0 && <ul className="grid gap-1">{atencao.map((t) => <li key={t}>{t}</li>)}</ul>}
              <AvisosImportacao estado={estado} />
              {atencao.length === 0 && !estado.avisos?.length && <p>Nada a observar.</p>}
            </div>
          ),
        },
        {
          tom: 'acao', titulo: 'Precisa de você', n: precisa,
          conteudo: (
            <div className="space-y-3">
              {precisa === 0 && <p>Nada pendente.</p>}
              {pend > 0 && p && (
                <ul className="grid gap-1">
                  {p.categorias_erp.length > 0 && <li>{plural(p.categorias_erp.length, 'categoria', 'categorias')} do sistema da empresa sem lugar no site</li>}
                  {p.fabricantes.length > 0 && <li>{plural(p.fabricantes.length, 'fabricante', 'fabricantes')} sem marca no site</li>}
                  {p.abreviacoes.length > 0 && <li>{plural(p.abreviacoes.length, 'abreviação', 'abreviações')} para revisar</li>}
                </ul>
              )}
              {estado.erros?.length > 0 && (
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-extrabold text-accent">Linhas com problema ({estado.erros.length})</h4>
                    <button type="button" onClick={relatorio} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline md:min-h-0">
                      <Icon name="download" className="h-4 w-4" />Baixar relatório
                    </button>
                  </div>
                  <p className="mb-2 text-muted">Essas linhas não entram. As outras continuam normalmente.</p>
                  <ul className="max-h-60 overflow-y-auto rounded-box border border-black/10 bg-white">
                    {estado.erros.map((e, i) => (
                      <li key={i} className="border-b border-black/10 px-3 py-2 last:border-0">
                        <b>Linha {e.linha}</b>{e.sku ? ` (SKU ${e.sku})` : ''}{e.campo ? ` · ${e.campo}` : ''}: {e.mensagem}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ),
        },
      ]} />

      <details className="group rounded-card border border-black/10">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-extrabold">
          Ver detalhes (produtos da planilha)
          <Icon name="down" className="h-4 w-4 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="border-t border-black/10 p-4"><LinhasTabela estado={estado} onAtualizado={onAtualizado} /></div>
      </details>

      <Rodape>
        <Button variant="ghost" disabled={descartando} onClick={onDescartar}>{descartando ? 'Descartando...' : 'Descartar e começar de novo'}</Button>
        <Button variant="primary" onClick={onAvancar}>
          {pend > 0 ? `Continuar: ajustar (${pend})` : 'Continuar para concluir'}
        </Button>
      </Rodape>
    </section>
  );
}

type TomSemaforo = 'ok' | 'atencao' | 'acao';
const ESTILO_SEMAFORO: Record<TomSemaforo, { caixa: string; luz: string }> = {
  ok: { caixa: 'border-green-200 bg-green-50 text-green-900 dark:border-green-700/50 dark:bg-green-900/20 dark:text-green-100', luz: 'bg-green-600' },
  atencao: { caixa: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-600/50 dark:bg-amber-900/20 dark:text-amber-100', luz: 'bg-amber-500' },
  acao: { caixa: 'border-accent/40 bg-accent/5 text-ink', luz: 'bg-accent' },
};
const SEMAFORO_APAGADO = { caixa: 'border-black/10 bg-white text-ink', luz: 'bg-black/20 dark:bg-white/30' };

/** Três grupos ("Tudo certo", "Atenção", "Precisa de você") com o número e os detalhes recolhidos. */
export function Semaforo({ grupos }: { grupos: { tom: TomSemaforo; titulo: string; n: number; conteudo: ReactNode }[] }) {
  const [aberto, setAberto] = useState<TomSemaforo | null>(null);
  return (
    <div className="grid items-start gap-3 md:grid-cols-3" role="group" aria-label="Resumo da prévia">
      {grupos.map((g) => {
        const est = g.n === 0 && g.tom !== 'ok' ? SEMAFORO_APAGADO : ESTILO_SEMAFORO[g.tom];
        const expandido = aberto === g.tom;
        return (
          <div key={g.tom} className={`min-w-0 rounded-card border ${est.caixa}`}>
            <button type="button" aria-expanded={expandido} aria-controls={`semaforo-${g.tom}`} onClick={() => setAberto(expandido ? null : g.tom)}
              className="flex min-h-11 w-full items-center gap-3 rounded-card p-4 text-left focus-visible:outline-2 focus-visible:outline-brand">
              <span aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 rounded-full ${est.luz}`} />
              <span className="min-w-0 flex-1 font-extrabold">{g.titulo} ({g.n.toLocaleString('pt-BR')})</span>
              <Icon name="down" className={`h-4 w-4 shrink-0 transition ${expandido ? 'rotate-180' : ''}`} />
            </button>
            <div id={`semaforo-${g.tom}`} hidden={!expandido} className="border-t border-black/10 px-4 pb-4 pt-3 text-sm">{g.conteudo}</div>
          </div>
        );
      })}
    </div>
  );
}

// Tabela das linhas da planilha, com filtros e o nome que vai para o site editável na própria linha.
function LinhasTabela({ estado, onAtualizado }: { estado: ImportacaoCompleta; onAtualizado: (e: ImportacaoCompleta) => void }) {
  const id = estado.id_importacao;
  const versao = estado;
  const temCategoriaDoSite = planilhaTemCategoriaDoSite(estado);
  const pendentes = estado.pendencias?.categorias_erp ?? [];
  // As entradas pendentes já existem nos mapas: dá para mapear direto da linha, antes de confirmar.
  const categorias = useApi(() => api.get<{ categorias: Categoria[] }>('/categorias'), [], pendentes.length > 0);
  const opcoes = opcoesDeCategoria(categorias.data?.categorias ?? []);
  const pendenteDe = (l: LinhaImportacao) => (l.origem_categoria === 'sem_categoria' && l.categoria_erp
    ? pendentes.find((p) => semAcento(p.nome_erp).toUpperCase() === semAcento(l.categoria_erp ?? '').toUpperCase()) ?? null : null);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>('Todas');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const linhas = useApi(
    () => api.get<{ itens: LinhaImportacao[]; paginacao: Paginacao }>(`/importacoes/${id}/linhas`, { filtro: FILTRO_API[filtro], pagina: page, limite: pageSize }),
    [id, filtro, page, pageSize, versao],
  );
  return (
    <div>
      <h4 className="mb-2 font-extrabold">Produtos da planilha</h4>
      <div className="mb-3"><ChipFilter label="Mostrar" options={FILTROS} value={filtro} onChange={(v) => { setFiltro(v); setPage(1); }} /></div>
      {linhas.error ? <ErrorState error={linhas.error} onRetry={linhas.reload} className="py-8" /> : (
        <div className="overflow-hidden rounded-card border border-black/10">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Linha</th>
                  <th className="px-3 font-medium">SKU</th>
                  <th className="px-3 font-medium">Nome que vai para o site</th>
                  <th className="min-w-40 px-3 font-medium">Categoria</th>
                  <th className="min-w-36 px-3 font-medium">Marca</th>
                  <th className="px-3 font-medium">Foto</th>
                  <th className="px-3 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody className="[&>tr]:border-t [&>tr]:border-black/10">
                {linhas.loading && !linhas.data && <tr><td colSpan={7}><Loading className="py-8" /></td></tr>}
                {linhas.data?.itens.map((l) => (
                  <LinhaTabela key={l.linha} id={id} l={l} temCategoriaDoSite={temCategoriaDoSite} pendente={pendenteDe(l)} opcoes={opcoes}
                    onMapeado={onAtualizado} />
                ))}
              </tbody>
            </table>
          </div>
          {linhas.data && linhas.data.itens.length === 0 && <p className="p-6 text-center text-muted">Nenhuma linha com esse filtro.</p>}
          {linhas.data && <Pagination page={page} pageSize={pageSize} total={linhas.data.paginacao.total} onPageChange={setPage}
            onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />}
        </div>
      )}
    </div>
  );
}

function LinhaTabela({ id, l, temCategoriaDoSite, pendente, opcoes, onMapeado }: {
  id: number; l: LinhaImportacao; temCategoriaDoSite: boolean; pendente: { id: number; nome_erp: string } | null; opcoes: OpcaoCategoria[];
  onMapeado: (e: ImportacaoCompleta) => void;
}) {
  const acao = ACAO_LINHA[l.acao] ?? { texto: l.acao, estilo: '' };
  const foto = SITUACAO_FOTO[l.foto] ?? { texto: l.foto, estilo: '' };
  const semCategoria = l.origem_categoria === 'sem_categoria';
  const origem = rotuloOrigem(l, temCategoriaDoSite);
  return (
    <tr className="align-top">
      <td className="px-3 py-3 text-muted">{l.linha}</td>
      <td className="whitespace-nowrap px-3 py-3">
        <span className="font-mono">{l.sku}</span>
        {l.codigo_barras && <span className="block text-xs text-muted">EAN {l.codigo_barras}</span>}
      </td>
      <td className="px-3 py-2">
        {l.acao === 'erro' ? <span>{l.nome_gerado ?? l.nome_erp ?? '—'}</span> : <NomeEditavel id={id} linha={l} />}
        {l.nome_definido && <span className="mt-1 block text-xs font-medium text-green-700">Nome escolhido pela equipe</span>}
        {l.nome_erp && l.nome_erp !== l.nome_gerado && <span className="mt-1 block text-xs text-muted">No sistema da empresa: {l.nome_erp}</span>}
        {l.abreviacoes_pendentes?.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1">
            {l.abreviacoes_pendentes.map((a) => <span key={a} className="rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">revisar “{a}”</span>)}
          </span>
        )}
        {l.erros?.length > 0 && <span className="mt-1 block text-xs text-accent">{l.erros.map(textoDoErro).join(' · ')}</span>}
      </td>
      <td className="px-3 py-3">
        {semCategoria ? <span className="text-muted">—</span> : <span>{l.categoria_final}{l.subcategoria_final ? ` > ${l.subcategoria_final}` : ''}</span>}
        <span className={`block text-xs ${semCategoria ? 'font-medium text-amber-800' : 'text-muted'}`}>{origem}</span>
        {l.categoria_erp && <span className="block text-xs text-muted">No sistema da empresa: {l.categoria_erp}</span>}
        {pendente && <MapearNaLinha id={id} pendente={pendente} opcoes={opcoes} onMapeado={onMapeado} />}
      </td>
      <td className="px-3 py-3">
        {l.marca_final ?? '—'}
        {l.marca_final && rotuloOrigemMarca(l.origem_marca) && <span className="block text-xs text-muted">{rotuloOrigemMarca(l.origem_marca)}</span>}
        {l.fabricante_erp && l.fabricante_erp !== l.marca_final && <span className="block text-xs text-muted">No sistema da empresa: {l.fabricante_erp}</span>}
      </td>
      <td className="px-3 py-3"><span className={`inline-block whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-medium ${foto.estilo}`}>{foto.texto}</span></td>
      <td className="px-3 py-3"><span className={`inline-block whitespace-nowrap rounded-pill px-2 py-0.5 text-xs font-medium ${acao.estilo}`}>{acao.texto}</span></td>
    </tr>
  );
}

// Categoria do ERP ainda sem mapa: escolhe a categoria do site ali mesmo (PUT na entrada pendente) e refaz a prévia.
function MapearNaLinha({ id, pendente, opcoes, onMapeado }: {
  id: number; pendente: { id: number; nome_erp: string }; opcoes: OpcaoCategoria[]; onMapeado: (e: ImportacaoCompleta) => void;
}) {
  const toast = useToast();
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const escolher = async (o: OpcaoCategoria | null) => {
    if (!o) return;
    setSalvando(true);
    setErro('');
    try {
      await api.put(`/mapas/categorias-erp/${pendente.id}`, { id_categoria: o.id_categoria, id_subcategoria: o.id_subcategoria, aplicar_aos_produtos: true });
      onMapeado(await reanalisar(id));
      toast(`“${pendente.nome_erp}” agora entra em “${o.rotulo}”. Prévia atualizada.`);
    } catch (e) {
      setErro(errorMessage(e));
      setSalvando(false);
    }
  };
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="mt-1 inline-flex min-h-11 items-center text-xs font-extrabold text-brand underline md:min-h-0">
        Escolher onde “{pendente.nome_erp}” entra
      </button>
    );
  }
  return (
    <div className="mt-2 grid min-w-56 gap-1">
      <CategoriaPicker opcoes={opcoes} value="" onChange={escolher} disabled={salvando} label={`Categoria do site para ${pendente.nome_erp}`} />
      {salvando && <span className="text-xs text-muted">Salvando e refazendo a prévia...</span>}
      {erro && <small role="alert" className="text-accent">{erro}</small>}
    </div>
  );
}

// Salva ao sair do campo ou com Enter (PATCH /importacoes/:id/linhas/:linha { nome }).
function NomeEditavel({ id, linha }: { id: number; linha: LinhaImportacao }) {
  const toast = useToast();
  const [salvo, setSalvo] = useState(linha.nome_gerado ?? '');
  const [texto, setTexto] = useState(salvo);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => { setSalvo(linha.nome_gerado ?? ''); setTexto(linha.nome_gerado ?? ''); }, [linha.nome_gerado]);

  const salvar = async () => {
    const nome = texto.trim();
    if (nome === salvo) return;
    if (!nome) { setErro('O nome não pode ficar vazio.'); return; }
    setSalvando(true);
    setErro('');
    try {
      await api.patch(`/importacoes/${id}/linhas/${linha.linha}`, { nome });
      setSalvo(nome);
      setTexto(nome);
      toast('Nome salvo para esta importação.');
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setSalvando(false);
    }
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); salvar(); }
    if (e.key === 'Escape') { setTexto(salvo); setErro(''); }
  };
  return (
    <>
      <input value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={salvar} onKeyDown={onKey} disabled={salvando} maxLength={200}
        aria-label={`Nome no site da linha ${linha.linha}`} aria-invalid={!!erro}
        className="w-full min-w-56 rounded-lg border border-black/10 bg-white px-2 py-1.5 font-medium focus:border-brand focus:outline-none" />
      {erro && <small role="alert" className="block text-accent">{erro}</small>}
    </>
  );
}
