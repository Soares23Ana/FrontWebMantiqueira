// "Novidade desde a última visita" para selos que mostram uma pendência (ex.: produtos para repor estoque).
// Guarda no navegador, por usuário, a última contagem vista. O selo mostra só o que aumentou depois disso.

const chaveDe = (nome: string, idUsuario: number | string | undefined) => `mantiqueira:visto:${nome}:${idUsuario ?? 'anonimo'}`;

export function lerVisto(nome: string, idUsuario: number | string | undefined): number | null {
  try {
    const v = localStorage.getItem(chaveDe(nome, idUsuario));
    return v === null ? null : Number(v) || 0;
  } catch {
    return null;
  }
}

export function gravarVisto(nome: string, idUsuario: number | string | undefined, n: number) {
  try { localStorage.setItem(chaveDe(nome, idUsuario), String(Math.max(0, n))); } catch { /* sem armazenamento: segue */ }
}

/**
 * Calcula o selo e acerta o que foi visto:
 *  - na própria tela: grava a contagem atual e o selo some;
 *  - nunca visitada: mostra o total;
 *  - aumentou: mostra só a diferença ("+2");
 *  - diminuiu: baixa a contagem vista (para um aumento depois voltar a aparecer certo).
 */
export function seloDesdeAVisita(nome: string, idUsuario: number | string | undefined, atual: number | undefined, naTela: boolean):
  { n: number; texto?: string } {
  if (atual === undefined) return { n: 0 };
  const visto = lerVisto(nome, idUsuario);
  if (naTela) {
    if (visto !== atual) gravarVisto(nome, idUsuario, atual);
    return { n: 0 };
  }
  if (visto === null) return { n: atual };
  if (atual < visto) {
    gravarVisto(nome, idUsuario, atual);
    return { n: 0 };
  }
  const novo = atual - visto;
  return novo > 0 ? { n: novo, texto: `+${novo > 99 ? '99' : novo}` } : { n: 0 };
}
