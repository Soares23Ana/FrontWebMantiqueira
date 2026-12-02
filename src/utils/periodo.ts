// Atalhos de período das listas do gestor (Pedidos). As datas são dias de Brasília (AAAA-MM-DD), como a API espera.
export type AtalhoPeriodo = 'hoje' | '7d' | '30d' | 'mes' | 'personalizado';

export const ATALHOS_PERIODO: AtalhoPeriodo[] = ['hoje', '7d', '30d', 'mes', 'personalizado'];
export const ROTULO_PERIODO: Record<AtalhoPeriodo, string> = { hoje: 'Hoje', '7d': '7 dias', '30d': '30 dias', mes: 'Este mês', personalizado: 'Personalizado' };

export const ehAtalhoPeriodo = (v: string | null): v is AtalhoPeriodo => !!v && (ATALHOS_PERIODO as string[]).includes(v);

/** Hoje em Brasília, "AAAA-MM-DD". */
export function hojeEmBrasilia(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** De/até de um atalho ("7 dias" = hoje e os 6 dias antes). "personalizado" não tem intervalo próprio. */
export function intervaloDoAtalho(atalho: Exclude<AtalhoPeriodo, 'personalizado'>, hoje = hojeEmBrasilia()): { de: string; ate: string } {
  if (atalho === 'hoje') return { de: hoje, ate: hoje };
  if (atalho === '7d') return { de: somarDias(hoje, -6), ate: hoje };
  if (atalho === '30d') return { de: somarDias(hoje, -29), ate: hoje };
  return { de: `${hoje.slice(0, 8)}01`, ate: hoje };
}
