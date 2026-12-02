import type { CSSProperties } from 'react';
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

// ---------- Cor livre (#rrggbb) ----------
// Além das 6 sugestões, o painel aceita qualquer cor em #rrggbb (minúsculas). No claro, cor chapada; no noturno, gradiente
// gerado a partir do código (classe "painel-livre" + variáveis CSS no index.css). O texto fica claro ou escuro conforme a cor.

/** Cor guardada no painel: um id da paleta ou "#rrggbb". */
export type CorValor = CorPainel | `#${string}`;

const HEX = /^#?([0-9a-f]{6})$/i;
export const ehCorPaleta = (c: unknown): c is CorPainel => typeof c === 'string' && PALETA.some((p) => p.id === c);

/** "#1F5C3A", "1f5c3a" ou " #1f5c3a " → "#1f5c3a"; qualquer outra coisa → null. */
export function normalizarHex(texto: string): `#${string}` | null {
  const m = HEX.exec(texto.trim());
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** O que vai para o back: o id antigo quando a cor é uma das 6 (pelo id ou pelo código exato), senão "#rrggbb". */
export function corParaEnviar(c: string): CorValor {
  if (ehCorPaleta(c)) return c;
  const hex = normalizarHex(c);
  if (!hex) return PALETA[0].id;
  return PALETA.find((p) => p.amostra === hex)?.id ?? hex;
}

/** Cor que veio do back: id da paleta, hex válido (normalizado) ou a cor padrão. */
export const lerCor = (c: unknown): CorValor => (ehCorPaleta(c) ? c : (typeof c === 'string' && normalizarHex(c)) || PALETA[0].id);

/** Código #rrggbb da cor (a amostra, para as 6). */
export const hexDaCor = (c: string): `#${string}` => (PALETA.find((p) => p.id === c)?.amostra as `#${string}` | undefined) ?? normalizarHex(c) ?? (PALETA[0].amostra as `#${string}`);

const canais = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const paraHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/** Mistura com outra cor (0 = a própria, 1 = a outra). */
export const misturar = (hex: string, com: string, t: number) => paraHex(canais(hex).map((v, i) => v + (canais(com)[i] - v) * t));

/** Luminância relativa (WCAG 2). */
export function luminancia(hex: string): number {
  const [r, g, b] = canais(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contraste = (a: string, b: string) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

export const TEXTO_CLARO = '#ffffff';
export const TEXTO_ESCURO = '#141a3f';
/** Contraste mínimo para o texto do painel (AA para texto comum). */
export const CONTRASTE_MINIMO = 4.5;

/** Texto claro ou escuro, o que tiver mais contraste com a cor; e se mesmo assim fica difícil de ler. */
export function textoParaCor(c: string): { escuro: boolean; cor: string; contraste: number; ilegivel: boolean } {
  const hex = hexDaCor(c);
  const comClaro = contraste(hex, TEXTO_CLARO);
  const comEscuro = contraste(hex, TEXTO_ESCURO);
  const escuro = comEscuro > comClaro;
  const melhor = Math.max(comClaro, comEscuro);
  return { escuro, cor: escuro ? TEXTO_ESCURO : TEXTO_CLARO, contraste: melhor, ilegivel: melhor < CONTRASTE_MINIMO };
}

/** Visual do painel: classe e estilo. As 6 cores usam as classes de antes; a cor livre usa "painel-livre" com variáveis. */
export function estiloPainel(c: string): { classe: string; estilo: CSSProperties; textoEscuro: boolean } {
  if (ehCorPaleta(c)) return { classe: `${classeCor(c)} text-white`, estilo: {}, textoEscuro: false };
  const hex = hexDaCor(c);
  const texto = textoParaCor(hex);
  const claro = misturar(hex, '#ffffff', 0.18);
  const [r, g, b] = canais(claro);
  return {
    classe: 'painel-livre',
    textoEscuro: texto.escuro,
    estilo: {
      color: texto.cor,
      '--painel-cor': hex,
      '--painel-escuro': misturar(hex, '#000000', 0.35),
      '--painel-claro': claro,
      '--painel-brilho': `rgb(${r} ${g} ${b} / 0.3)`,
    } as CSSProperties,
  };
}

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
  /** Id da paleta ou "#rrggbb" (cor livre). */
  cor: string;
  imagem: string | null;
  ativo?: boolean;
  marca?: { id_marca: number; nome: string; slug: string; ativo?: boolean } | null;
}

export interface PainelMarca {
  slug: string;
  nome: string;
  texto: string;
  classe: string;
  /** Variáveis e cor do texto da cor livre (vazio nas 6 cores da paleta). */
  estilo: CSSProperties;
  /** Cor clara: texto e botão escuros. */
  textoEscuro: boolean;
  imagem: string | null;
}

/** Painéis prontos para a loja: do CMS quando houver; sem configuração, os de brands.ts (visual de antes). */
export function paineisFinais(itens: ItemMarcaHome[] | null | undefined): PainelMarca[] {
  if (!itens || itens.length === 0) {
    return brands.map((b) => ({ slug: b.id, nome: b.name, texto: b.text, ...visual(DE_CLASSE[b.bg] ?? 'azul-escuro'), imagem: b.image }));
  }
  return itens.filter((i) => i.ativo !== false).map((i) => {
    const padrao = padraoPainel(i.marca_slug);
    const nome = i.marca?.nome ?? brands.find((b) => b.id === i.marca_slug)?.name ?? i.marca_slug;
    return { slug: i.marca?.slug ?? i.marca_slug, nome, texto: i.texto || padrao.texto, ...visual(lerCor(i.cor)), imagem: i.imagem || padrao.imagem };
  });
}

function visual(cor: string) {
  const { classe, estilo, textoEscuro } = estiloPainel(cor);
  return { classe, estilo, textoEscuro };
}
