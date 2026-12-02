import type { AvisoGestor, TipoAviso } from '../types';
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
};

export const fraseAviso = (a: Pick<AvisoGestor, 'tipo' | 'quantidade' | 'titulo'>) =>
  FRASE[a.tipo]?.(a.quantidade) ?? `${a.quantidade.toLocaleString('pt-BR')} · ${a.titulo}`;

// Endereço que abre exatamente a lista contada. O back manda os pedidos de senha para /gestor/clientes, que abre na lista
// de todos os clientes; aqui vai direto para o chip "Com pedido de senha".
const ROTA: Partial<Record<TipoAviso, string>> = {
  redefinicao_senha: '/gestor/clientes?senha=pendente',
};
export const rotaAviso = (a: Pick<AvisoGestor, 'tipo' | 'rota'>) => ROTA[a.tipo] ?? a.rota;

/** Avisos que valem (as linhas somem quando resolvidas: quantidade 0). */
export const avisosAtivos = (avisos: AvisoGestor[]) => avisos.filter((a) => a.quantidade > 0);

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
    localStorage.setItem(CHAVE_VISTOS(idUsuario), JSON.stringify(Object.fromEntries(avisosAtivos(avisos).map((a) => [a.tipo, a.quantidade]))));
  } catch { /* nada */ }
}

/** Há aviso novo (tipo que não estava, ou que cresceu) desde o "Marcar como vistos"? */
export function temAvisoNovo(avisos: AvisoGestor[], vistos: Record<string, number>) {
  return avisosAtivos(avisos).some((a) => a.quantidade > (vistos[a.tipo] ?? 0));
}
