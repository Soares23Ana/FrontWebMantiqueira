// Comparação entre períodos nas Métricas.

const DIA = 86_400_000;
const paraData = (d: string) => Date.parse(`${d}T00:00:00Z`);
const paraTexto = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Período imediatamente anterior, com o mesmo número de dias: 01/11–30/11 → 02/10–31/10. */
export function periodoAnterior(de: string, ate: string): { de: string; ate: string } {
  const ini = paraData(de);
  const fim = paraData(ate);
  const dias = Math.max(1, Math.round((fim - ini) / DIA) + 1);
  const fimAnterior = ini - DIA;
  return { de: paraTexto(fimAnterior - (dias - 1) * DIA), ate: paraTexto(fimAnterior) };
}

export interface Variacao {
  /** 'subiu', 'caiu', 'igual' ou 'novo' (antes era zero). */
  tipo: 'subiu' | 'caiu' | 'igual' | 'novo';
  /** Variação em %, arredondada (só para subiu/caiu). */
  pct: number;
  texto: string;
}

/** Variação de `atual` em relação a `anterior`, com o texto já pronto ("▲ 12%", "▼ 5%", "igual", "novo"). */
export function variacao(atual: number, anterior: number): Variacao {
  if (atual === anterior) return { tipo: 'igual', pct: 0, texto: 'igual' };
  if (anterior === 0) return { tipo: 'novo', pct: 0, texto: `antes: 0` };
  const pct = Math.round(((atual - anterior) / anterior) * 100);
  const valor = Math.abs(pct).toLocaleString('pt-BR');
  return pct >= 0 ? { tipo: 'subiu', pct, texto: `▲ ${valor}%` } : { tipo: 'caiu', pct, texto: `▼ ${valor}%` };
}
