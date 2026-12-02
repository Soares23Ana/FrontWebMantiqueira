/**
 * Selo numérico de notificação, igual em todo o gestor (menu, sino, filtros e cartões).
 *
 * Cor com significado:
 *  - "novidade" (vermelho): algo novo desde a última visita (pedidos não abertos, avisos novos);
 *  - "pendencia" (laranja): algo que continua pendente até alguém tratar (estoque a repor, pedidos de senha).
 *
 * Nunca aparece com 0 (nem negativo). A partir de 100 mostra "99+". O texto completo vai no title e no aria-label.
 */
export type TomBadge = 'novidade' | 'pendencia';

const TOM: Record<TomBadge, string> = {
  novidade: 'bg-accent text-white',
  pendencia: 'bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-500/40',
};

export const textoBadge = (n: number) => (n > 99 ? '99+' : String(n));

interface Props {
  n: number | null | undefined;
  /** Texto completo para o title e o leitor de tela, ex.: "3 pedidos novos". */
  rotulo: string;
  tom?: TomBadge;
  /** Mostra outro texto no lugar do número (ex.: "+2" para o que é novo desde a última visita). */
  texto?: string;
  className?: string;
}

export default function Badge({ n, rotulo, tom = 'novidade', texto, className = '' }: Props) {
  if (!n || n <= 0) return null;
  return (
    <span role="img" aria-label={rotulo} title={rotulo}
      className={`inline-grid h-5 min-w-5 shrink-0 place-items-center whitespace-nowrap rounded-full px-1.5 text-[11px] font-extrabold leading-none tabular-nums ${TOM[tom]} ${className}`}>
      {texto ?? textoBadge(n)}
    </span>
  );
}
