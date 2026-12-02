// Quantidade de um item: sempre múltiplo da embalagem de venda, com no mínimo 1 múltiplo e o mesmo teto da API.
export const QUANTIDADE_MAXIMA = 100_000;

/** Arredonda para o múltiplo de venda mais próximo (sem passar de um teto, se houver). */
export function toMultiple(qty: number, multiplo: number, max?: number): number {
  const m = Math.max(1, multiplo);
  let q = Math.max(m, Math.round(qty / m) * m);
  if (max !== undefined) q = Math.min(q, Math.max(m, Math.floor(max / m) * m));
  return q;
}

export interface QuantidadeAjustada {
  /** Quantidade final, já no múltiplo de venda. */
  quantidade: number;
  /** Aviso para a pessoa quando o número digitado mudou (vazio = ficou como digitou). */
  aviso: string;
}

/**
 * Lê o que a pessoa digitou ou colou ("120", "1.200", " 36 un") e devolve a quantidade válida mais próxima.
 * Devolve null quando não há número nenhum (o campo volta ao valor anterior).
 */
export function ajustarQuantidade(texto: string, multiplo: number): QuantidadeAjustada | null {
  const digitos = texto.replace(/\D/g, '');
  if (!digitos) return null;
  const m = Math.max(1, multiplo);
  const digitada = Number(digitos.slice(0, 9));
  const quantidade = toMultiple(digitada, m, QUANTIDADE_MAXIMA);
  if (quantidade === digitada) return { quantidade, aviso: '' };
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  const aviso = digitada > QUANTIDADE_MAXIMA
    ? `Ajustamos para ${fmt(quantidade)} (limite de ${fmt(QUANTIDADE_MAXIMA)} unidades por item)`
    : m > 1
      ? `Ajustamos para ${fmt(quantidade)} (vendido em múltiplos de ${m})`
      : `Ajustamos para ${fmt(quantidade)} (quantidade mínima)`;
  return { quantidade, aviso };
}
