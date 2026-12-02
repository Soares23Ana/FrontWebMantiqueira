import { brands } from './brands';

// Paleta fechada dos painéis de marca (Conteúdo > Página inicial). Os ids são os que o back aceita em home.marcas (cor).
// No claro, cor chapada; no noturno, cada uma vira um gradiente com brilho (classes "painel-*" no index.css).
// Todas com texto branco legível (contraste AA ou melhor).
export type CorPainel = 'azul-escuro' | 'azul' | 'vermelho' | 'verde' | 'roxo' | 'grafite';

export const PALETA: { id: CorPainel; nome: string; classe: string; amostra: string }[] = [
  { id: 'azul-escuro', nome: 'Azul escuro', classe: 'bg-brand-dark painel-azul-escuro', amostra: '#1b2470' },
  { id: 'azul', nome: 'Azul', classe: 'bg-brand painel-azul', amostra: '#2b3990' },
  { id: 'vermelho', nome: 'Vermelho', classe: 'bg-accent painel-vermelho', amostra: '#e30613' },
  { id: 'verde', nome: 'Verde', classe: 'bg-[#1f5c3a] painel-verde', amostra: '#1f5c3a' },
  { id: 'roxo', nome: 'Roxo', classe: 'bg-[#4b2a85] painel-roxo', amostra: '#4b2a85' },
  { id: 'grafite', nome: 'Grafite', classe: 'bg-[#2d3340] painel-grafite', amostra: '#2d3340' },
];

export const classeCor = (cor: string | null | undefined) => (PALETA.find((p) => p.id === cor) ?? PALETA[0]).classe;

// Cor dos painéis de src/data/brands.ts (classe antiga) na paleta.
const DE_CLASSE: Record<string, CorPainel> = { 'bg-brand-dark': 'azul-escuro', 'bg-brand': 'azul', 'bg-accent': 'vermelho' };

/** Padrão de um painel: o de src/data/brands.ts, ou um neutro para marca sem texto editorial. */
export function padraoPainel(slug: string): { texto: string; cor: CorPainel; imagem: string | null } {
  const b = brands.find((x) => x.id === slug);
  return b ? { texto: b.text, cor: DE_CLASSE[b.bg] ?? 'azul-escuro', imagem: b.image } : { texto: '', cor: 'azul-escuro', imagem: null };
}

/** Item de home.marcas como a API devolve (no público, já sem os desligados e com a marca resolvida). */
export interface ItemMarcaHome {
  marca_slug: string;
  texto: string | null;
  cor: CorPainel;
  imagem: string | null;
  ativo?: boolean;
  marca?: { id_marca: number; nome: string; slug: string; ativo?: boolean } | null;
}

export interface PainelMarca {
  slug: string;
  nome: string;
  texto: string;
  classe: string;
  imagem: string | null;
}

/** Painéis prontos para a loja: do CMS quando houver; sem configuração, os de brands.ts (visual de antes). */
export function paineisFinais(itens: ItemMarcaHome[] | null | undefined): PainelMarca[] {
  if (!itens || itens.length === 0) {
    return brands.map((b) => ({ slug: b.id, nome: b.name, texto: b.text, classe: classeCor(DE_CLASSE[b.bg]), imagem: b.image }));
  }
  return itens.filter((i) => i.ativo !== false).map((i) => {
    const padrao = padraoPainel(i.marca_slug);
    const nome = i.marca?.nome ?? brands.find((b) => b.id === i.marca_slug)?.name ?? i.marca_slug;
    return { slug: i.marca?.slug ?? i.marca_slug, nome, texto: i.texto || padrao.texto, classe: classeCor(i.cor), imagem: i.imagem || padrao.imagem };
  });
}
