import type { Categoria, ErroImportacao, ImportacaoCompleta, LinhaImportacao, OrigemMarca, ResumoImportacao } from '../types';

/** O contrato não fixa se nomes relacionados vêm como texto ou objeto { nome }: aceita os dois. */
export const nomeDe = (v: string | { nome: string } | null | undefined): string => (v == null ? '' : typeof v === 'string' ? v : v.nome ?? '');

export const textoDoAviso = (a: ImportacaoCompleta['avisos'][number]) =>
  typeof a === 'string' ? a : a.linha ? `Linha ${a.linha}: ${a.mensagem}` : a.mensagem;

export const textoDoErro = (e: string | ErroImportacao) => (typeof e === 'string' ? e : e.mensagem);

export const ORIGEM_CATEGORIA: Record<LinhaImportacao['origem_categoria'], string> = {
  planilha: 'da planilha',
  mapa_erp: 'pela tradução do sistema da empresa',
  mantida: 'já tinha',
  sem_categoria: 'sem categoria',
};

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();

/** A planilha traz categoria do site? (SUBCATEGORIA, ou CATEGORIA lida como do site.) */
export const planilhaTemCategoriaDoSite = (e: Pick<ImportacaoCompleta, 'colunas_reconhecidas' | 'interpretacao_categoria'>) => {
  const cols = (e.colunas_reconhecidas ?? []).map(normalizar);
  return cols.includes('SUBCATEGORIA') || (cols.includes('CATEGORIA') && e.interpretacao_categoria === 'site');
};

/**
 * Rótulo da origem da categoria. O back atual manda "mantida" para o produto que ficou com a categoria que já tinha
 * ("já tinha" na tela). Lotes antigos, analisados antes dessa mudança, ainda trazem "planilha" nesses casos: para eles vale
 * a regra antiga (produto existente numa planilha sem categoria do site, ou linha sem mudança nenhuma = "já tinha").
 */
export function rotuloOrigem(l: Pick<LinhaImportacao, 'origem_categoria' | 'acao'>, temCategoriaDoSite: boolean) {
  if (l.origem_categoria === 'planilha' && (l.acao === 'inalterado' || (l.acao === 'atualizar' && !temCategoriaDoSite))) return ORIGEM_CATEGORIA.mantida;
  return ORIGEM_CATEGORIA[l.origem_categoria] ?? l.origem_categoria;
}

export const SITUACAO_FOTO: Record<LinhaImportacao['foto'], { texto: string; estilo: string }> = {
  casada: { texto: 'Foto nova do ZIP', estilo: 'bg-green-100 text-green-800' },
  ja_tem: { texto: 'Já tem foto', estilo: 'bg-surface text-muted' },
  sem: { texto: 'Sem foto', estilo: 'bg-amber-100 text-amber-800' },
};

export const ACAO_LINHA: Record<LinhaImportacao['acao'], { texto: string; estilo: string }> = {
  criar: { texto: 'Novo', estilo: 'bg-brand/10 text-brand' },
  atualizar: { texto: 'Atualizado', estilo: 'bg-green-100 text-green-800' },
  inalterado: { texto: 'Sem mudança', estilo: 'bg-surface text-muted' },
  erro: { texto: 'Com problema', estilo: 'bg-accent/10 text-accent' },
};

export const ETAPA_PROGRESSO: Record<string, string> = { produtos: 'Gravando os produtos', fotos: 'Colocando as fotos' };

export const formatarTamanho = (bytes: number) => {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
};

/** Total de pendências (categorias do ERP, fabricantes e abreviações). */
export const totalPendencias = (e: Pick<ImportacaoCompleta, 'pendencias'> | null | undefined) =>
  e?.pendencias ? e.pendencias.categorias_erp.length + e.pendencias.fabricantes.length + e.pendencias.abreviacoes.length : 0;

/** Opção do seletor "Categoria > Subcategoria" (a categoria sozinha também vale). */
export interface OpcaoCategoria {
  chave: string;
  rotulo: string;
  id_categoria: number;
  id_subcategoria: number | null;
}

export function opcoesDeCategoria(categorias: Categoria[]): OpcaoCategoria[] {
  const out: OpcaoCategoria[] = [];
  for (const c of categorias) {
    out.push({ chave: `${c.id_categoria}`, rotulo: c.nome, id_categoria: c.id_categoria, id_subcategoria: null });
    for (const s of c.subcategorias ?? []) {
      out.push({ chave: `${c.id_categoria}-${s.id_categoria}`, rotulo: `${c.nome} > ${s.nome}`, id_categoria: c.id_categoria, id_subcategoria: s.id_categoria });
    }
  }
  return out;
}

/** Busca sem acento e sem diferença de maiúsculas. */
export const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const ORIGEM_MARCA: Record<OrigemMarca, string> = {
  planilha: 'da planilha',
  regra_nome: 'pela palavra no nome',
  palavra_nome: 'pela palavra no nome', // valor antigo
  mapa_fabricante: 'pelo fabricante',
  fabricante: 'pelo fabricante',
};

/** Rótulo da origem da marca; vazio quando não vem ou é um valor desconhecido (não inventa rótulo). */
export const rotuloOrigemMarca = (o: string | null | undefined): string => (o ? ORIGEM_MARCA[o as OrigemMarca] ?? '' : '');

/** Marcas novas do resumo: o número vem em marcas_criadas e, se vierem, os nomes em marcas_criadas_nomes. */
export function marcasCriadas(r: Pick<ResumoImportacao, 'marcas_criadas' | 'marcas_criadas_nomes'> | null | undefined): { total: number; nomes: string[] } {
  const nomes = Array.isArray(r?.marcas_criadas_nomes) ? r.marcas_criadas_nomes.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : [];
  const numero = typeof r?.marcas_criadas === 'number' && Number.isFinite(r.marcas_criadas) ? r.marcas_criadas : 0;
  return { total: Math.max(numero, nomes.length), nomes };
}

/** "2 marcas novas: Huggies e Bic" com os nomes; só "4 marcas novas" sem eles. Vazio quando não há marca nova. */
export function textoMarcasNovas(r: Parameters<typeof marcasCriadas>[0]): string {
  const { total, nomes } = marcasCriadas(r);
  if (!total) return '';
  const base = total === 1 ? '1 marca nova' : `${total.toLocaleString('pt-BR')} marcas novas`;
  return nomes.length ? `${base}: ${listaCurta(nomes)}` : base;
}

/** "Huggies, Bic e mais 3" para listas curtas no resumo. */
export function listaCurta(nomes: string[], max = 5): string {
  if (nomes.length <= max) return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes.join('');
  return `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}`;
}
