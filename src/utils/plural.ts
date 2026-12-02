/**
 * "1 sessão" / "3 sessões": número formatado em pt-BR e a palavra certa. Use no lugar de "sessão(ões)" e "pedido(s)".
 * Zero vai no plural ("0 pedidos"), como se fala em português.
 */
export function plural(n: number, singular: string, pluralTxt: string): string {
  return `${n.toLocaleString('pt-BR')} ${palavra(n, singular, pluralTxt)}`;
}

/** Só a palavra (para quando o número aparece separado, ex.: <b>3</b> pedidos). */
export function palavra(n: number, singular: string, pluralTxt: string): string {
  return n === 1 ? singular : pluralTxt;
}
