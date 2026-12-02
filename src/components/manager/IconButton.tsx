import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon';
import type { IconName } from '../Icon';

type Props = Omit<ComponentProps<'button'>, 'children'> & {
  icon: IconName;
  /** Nome completo para leitores de tela (ex.: "Editar Sabonete Rosa"). */
  label: string;
  /** Texto curto da dica visível (ex.: "Editar produto"). Sem ele, a dica usa o label. */
  title?: string;
  /** true: vermelho sempre; 'hover': cinza/marca e vermelho só no hover e no foco (ação destrutiva discreta). */
  danger?: boolean | 'hover';
};

/**
 * Botão só de ícone com dica visível ao passar o mouse ou focar pelo teclado. A dica é desenhada fora da tabela (portal),
 * para não ser cortada pela rolagem horizontal das tabelas, e não usa o "title" nativo (que demora e some no toque).
 */
export default function IconButton({ icon, label, title, danger = false, className = '', onMouseEnter, onMouseLeave, onFocus, onBlur, ...rest }: Props) {
  const botao = useRef<HTMLButtonElement>(null);
  const [dica, setDica] = useState<{ x: number; y: number } | null>(null);
  const mostrar = () => {
    const r = botao.current?.getBoundingClientRect();
    if (r) setDica({ x: r.left + r.width / 2, y: r.top });
  };
  const esconder = () => setDica(null);
  const texto = title ?? label;
  return (
    <>
      <button ref={botao} type="button" aria-label={label}
        onMouseEnter={(e) => { mostrar(); onMouseEnter?.(e); }} onMouseLeave={(e) => { esconder(); onMouseLeave?.(e); }}
        onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) mostrar(); onFocus?.(e); }} onBlur={(e) => { esconder(); onBlur?.(e); }}
        className={`grid h-11 w-11 place-items-center rounded-full transition disabled:opacity-30 md:h-9 md:w-9 ${danger === 'hover' ? 'text-brand hover:bg-accent/10 hover:text-accent focus-visible:bg-accent/10 focus-visible:text-accent' : danger ? 'text-accent hover:bg-accent/10' : 'text-brand hover:bg-brand/10'} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${className}`}
        {...rest}>
        <Icon name={icon} className="h-5 w-5" />
      </button>
      {dica && createPortal(
        <span role="tooltip" style={{ left: dica.x, top: dica.y }}
          className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-[calc(100%+6px)] whitespace-nowrap rounded-control bg-ink px-2 py-1 text-xs font-medium text-surface shadow-lg">
          {texto}
        </span>,
        document.body,
      )}
    </>
  );
}
