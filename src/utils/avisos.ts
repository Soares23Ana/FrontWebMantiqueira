import type { AvisoGestor, AvisosGestor, TipoAviso } from '../types';
import { plural } from './plural';

// Frase de cada aviso do sino, com o número e o motivo (ex.: "13 produtos para repor estoque").
const FRASE: Record<TipoAviso, (n: number) => string> = {
  estoque_baixo: (n) => `${plural(n, 'produto', 'produtos')} para repor estoque`,
  pedido_parado: (n) => plural(n, 'pedido parado', 'pedidos parados'),
  novos_cadastros: (n) => `${plural(n, 'cliente novo', 'clientes novos')} (7 dias)`,
  redefinicao_senha: (n) => plural(n, 'pedido de nova senha', 'pedidos de nova senha'),
  produto_sem_foto: (n) => plural(n, 'produto sem foto', 'produtos sem foto'),
  produto_sem_categoria: (n) => plural(n, 'produto sem categoria', 'produtos sem categoria'),
  mapa_pendente: (n) => `${plural(n, 'tradução pendente', 'traduções pendentes')} do sistema da empresa`,
  importacao_aguardando: (n) => `${plural(n, 'importação aguardando', 'importações aguardando')} confirmação`,
  contas_exemplo: (n) => `${plural(n, 'conta de exemplo', 'contas de exemplo')} na equipe`,
  contatos_exemplo: (n) => `${plural(n, 'contato de exemplo', 'contatos de exemplo')} nas configurações`,
};

// Título curto quando o back não manda a quantidade (o aviso vale, mas sem número).
const TITULO: Record<TipoAviso, string> = {
  estoque_baixo: 'Produtos para repor estoque',
  pedido_parado: 'Pedidos parados',
  novos_cadastros: 'Clientes novos (7 dias)',
  redefinicao_senha: 'Pedidos de nova senha',
  produto_sem_foto: 'Produtos sem foto',
  produto_sem_categoria: 'Produtos sem categoria',
  mapa_pendente: 'Traduções pendentes do sistema da empresa',
  importacao_aguardando: 'Importação aguardando confirmação',
  contas_exemplo: 'Contas de exemplo na equipe',
  contatos_exemplo: 'Contatos de exemplo nas configurações',
};

// Destino de cada tipo conhecido. Um tipo que o front não conhece vai para o Painel (link neutro), nunca para um
// endereço desconhecido. O back manda os pedidos de senha para /gestor/clientes; aqui vai direto para o chip.
const ROTA: Record<TipoAviso, string | null> = {
  estoque_baixo: null,
  pedido_parado: null,
  novos_cadastros: null,
  redefinicao_senha: '/gestor/clientes?senha=pendente',
  produto_sem_foto: null,
  produto_sem_categoria: null,
  mapa_pendente: null,
  importacao_aguardando: null,
  contas_exemplo: '/gestor/equipe',
  contatos_exemplo: '/gestor/configuracoes',
};
export const ROTA_NEUTRA = '/gestor';

export const avisoConhecido = (tipo: string): tipo is TipoAviso => Object.prototype.hasOwnProperty.call(FRASE, tipo);

/** Texto principal da linha: frase com número para os tipos conhecidos; para um tipo desconhecido, o texto do back. */
export function fraseAviso(a: Pick<AvisoGestor, 'tipo' | 'quantidade' | 'titulo'>): string {
  if (!avisoConhecido(a.tipo)) return a.titulo || 'Aviso';
  return typeof a.quantidade === 'number' ? FRASE[a.tipo](a.quantidade) : TITULO[a.tipo];
}

export function rotaAviso(a: Pick<AvisoGestor, 'tipo' | 'rota'>): string {
  if (!avisoConhecido(a.tipo)) return ROTA_NEUTRA;
  return ROTA[a.tipo] ?? (a.rota?.startsWith('/gestor') ? a.rota : ROTA_NEUTRA);
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * Confere a resposta de GET /painel/avisos antes de usar: ignora itens que não são objeto ou sem tipo, aceita quantidade
 * em texto ("3"), troca quantidade ausente por null (aviso sem número) e garante textos vazios em vez de undefined.
 */
export function lerAvisos(r: unknown): AvisosGestor {
  const bruto = r && typeof r === 'object' ? (r as { total?: unknown; avisos?: unknown }) : {};
  const lista = Array.isArray(bruto.avisos) ? bruto.avisos : [];
  const avisos: AvisoGestor[] = [];
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    const i = item as Record<string, unknown>;
    const tipo = texto(i.tipo);
    if (!tipo) continue;
    const q = typeof i.quantidade === 'string' && i.quantidade.trim() !== '' ? Number(i.quantidade) : i.quantidade;
    avisos.push({
      tipo,
      quantidade: typeof q === 'number' && Number.isFinite(q) ? Math.max(0, Math.floor(q)) : null,
      titulo: texto(i.titulo),
      detalhe: texto(i.detalhe),
      rota: texto(i.rota),
    });
  }
  const total = typeof bruto.total === 'number' && Number.isFinite(bruto.total) ? bruto.total : avisosAtivos(avisos).length;
  return { total, avisos };
}

/** Avisos que valem (as linhas somem quando resolvidas: quantidade 0). Sem quantidade, o aviso vale. */
export const avisosAtivos = (avisos: AvisoGestor[]) => avisos.filter((a) => a.quantidade == null || a.quantidade > 0);

// Para "visto": aviso sem número conta como 1.
const peso = (a: AvisoGestor) => a.quantidade ?? 1;

// "Marcar como vistos" do sino: guarda a quantidade de cada aviso; o selo volta quando surge um aviso novo ou um cresce.
const CHAVE_VISTOS = (idUsuario: number | string | undefined) => `mantiqueira:avisos-vistos:${idUsuario ?? 'anonimo'}`;

export function lerAvisosVistos(idUsuario: number | string | undefined): Record<string, number> | null {
  try {
    const v = localStorage.getItem(CHAVE_VISTOS(idUsuario));
    return v ? (JSON.parse(v) as Record<string, number>) : null;
  } catch {
    return null;
  }
}

export function marcarAvisosVistos(idUsuario: number | string | undefined, avisos: AvisoGestor[]) {
  try {
    localStorage.setItem(CHAVE_VISTOS(idUsuario), JSON.stringify(Object.fromEntries(avisosAtivos(avisos).map((a) => [a.tipo, peso(a)]))));
  } catch { /* nada */ }
}

/** Há aviso novo (tipo que não estava, ou que cresceu) desde o "Marcar como vistos"? */
export function temAvisoNovo(avisos: AvisoGestor[], vistos: Record<string, number>) {
  return avisosAtivos(avisos).some((a) => peso(a) > (vistos[a.tipo] ?? 0));
}
