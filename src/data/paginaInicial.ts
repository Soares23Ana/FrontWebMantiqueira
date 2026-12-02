import type { Destino } from '../types';

// Página inicial editável (Conteúdo > Página inicial). Os textos e as imagens abaixo são o padrão: valem enquanto o bloco
// não existe, e campo a campo quando ele vem vazio. A loja e o formulário do gestor (pré-visualização) usam os mesmos.

export const CHAVES_HOME = { abertura: 'home.abertura', faixa: 'home.faixa', beneficios: 'home.beneficios', marcas: 'home.marcas' } as const;
export type ChaveHome = (typeof CHAVES_HOME)[keyof typeof CHAVES_HOME];

/** Limites do back (servicos/paginaInicial.js). */
export const LIMITES = {
  abertura: { titulo: 90, subtitulo: 220, botao_texto: 30 },
  faixa: { titulo: 90 },
  beneficio: { titulo: 40, texto: 120 },
  marca: { texto: 140 },
  imagens: 3,
} as const;

export interface ConteudoAbertura {
  titulo: string | null;
  subtitulo: string | null;
  botao_texto: string | null;
  /** Como a API devolve: o link interno já resolvido. */
  botao_destino?: Destino | null;
  imagens: string[];
}
export interface ConteudoFaixa {
  titulo: string | null;
  imagens: string[];
}
export interface Beneficio {
  titulo: string | null;
  texto: string | null;
}
export interface ConteudoBeneficios {
  itens: Beneficio[];
}

export interface BlocoHome<T> {
  chave: ChaveHome;
  ativo: boolean;
  atualizado_em?: string;
  conteudo: T;
}

export const PADRAO_ABERTURA = {
  titulo: 'Higiene, farmácia e bebê num só pedido.',
  subtitulo: 'Pedido online 24 horas, por marca ou categoria. Acompanhe cada pedido em Minha conta.',
  botao_texto: 'Ver ofertas',
  imagens: ['/img/paixao.webp', '/img/huggies.webp', '/img/phebo.webp'],
};

export const PADRAO_FAIXA = {
  titulo: 'Tudo para a sua casa e a sua saúde.',
  imagens: ['/img/huggies.webp', '/img/granado.webp', '/img/phebo.webp'],
  textosAlternativos: ['Fralda Huggies', 'Sabonete Granado Bebê', 'Sabonete Phebo'],
};

// Só o que o sistema faz de verdade (sem frete, valor mínimo ou número de itens, que dependem da empresa confirmar).
export const PADRAO_BENEFICIOS: { titulo: string; texto: string }[] = [
  { titulo: 'Pedido online 24 horas', texto: 'Monte e envie o pedido quando for melhor para a sua loja.' },
  { titulo: 'Acompanhe cada pedido', texto: 'Veja o andamento e o histórico em Minha conta e receba avisos a cada etapa.' },
  { titulo: 'Catálogo por marca e categoria', texto: 'Higiene, farmácia, bebê, limpeza e bazar, com a disponibilidade de cada produto.' },
];

const texto = (v: string | null | undefined, padrao: string) => (v && v.trim() ? v : padrao);

/** Imagem de cada posição: a enviada pela equipe ou, sem ela, a do padrão. */
export const imagensComPadrao = (imagens: string[] | undefined, padrao: string[]) => padrao.map((p, i) => imagens?.[i] || p);

/** Abertura pronta para mostrar: cada campo vazio cai no padrão. O botão só muda quando tem texto e destino. */
export function aberturaFinal(c: Partial<ConteudoAbertura> | null | undefined) {
  const temBotao = !!(c?.botao_texto && c.botao_destino && c.botao_destino.tipo !== 'nenhum' && c.botao_destino.link);
  return {
    titulo: texto(c?.titulo, PADRAO_ABERTURA.titulo),
    subtitulo: texto(c?.subtitulo, PADRAO_ABERTURA.subtitulo),
    botao: temBotao ? { texto: c!.botao_texto!, link: c!.botao_destino!.link! } : null,
    imagens: imagensComPadrao(c?.imagens, PADRAO_ABERTURA.imagens),
  };
}

export function faixaFinal(c: Partial<ConteudoFaixa> | null | undefined) {
  return { titulo: texto(c?.titulo, PADRAO_FAIXA.titulo), imagens: imagensComPadrao(c?.imagens, PADRAO_FAIXA.imagens) };
}

export function beneficiosFinal(c: Partial<ConteudoBeneficios> | null | undefined) {
  return PADRAO_BENEFICIOS.map((p, i) => ({ titulo: texto(c?.itens?.[i]?.titulo, p.titulo), texto: texto(c?.itens?.[i]?.texto, p.texto) }));
}
