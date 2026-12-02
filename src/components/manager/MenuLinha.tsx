import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon';

export interface ItemMenuLinha {
  rotulo: string;
  onSelect: () => void;
  /** Ação destrutiva (ex.: Excluir): texto vermelho. */
  perigo?: boolean;
  disabled?: boolean;
}

/**
 * Botão "⋯" com as ações de uma linha de tabela. O menu abre fora da tabela (portal, posição fixa), para não ser cortado
 * pela rolagem horizontal. Setas, Home e End movem entre as opções; Esc fecha e devolve o foco ao botão.
 */
export default function MenuLinha({ rotulo, itens }: { rotulo: string; itens: ItemMenuLinha[] }) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number; acima: boolean }>({ top: 0, right: 0, acima: false });
  const botao = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!aberto || !botao.current) return;
    const r = botao.current.getBoundingClientRect();
    const altura = itens.length * 44 + 12;
    const acima = r.bottom + altura > window.innerHeight && r.top > altura;
    setPos({ top: acima ? r.top - 4 : r.bottom + 4, right: Math.max(8, window.innerWidth - r.right), acima });
  }, [aberto, itens.length]);

  useEffect(() => {
    if (!aberto) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const fora = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node)) setAberto(false);
    };
    const fechar = () => setAberto(false);
    document.addEventListener('mousedown', fora);
    window.addEventListener('scroll', fechar, true);
    window.addEventListener('resize', fechar);
    return () => {
      document.removeEventListener('mousedown', fora);
      window.removeEventListener('scroll', fechar, true);
      window.removeEventListener('resize', fechar);
    };
  }, [aberto]);

  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const opcoes = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const i = opcoes.indexOf(document.activeElement as HTMLElement);
    const ir = (n: number) => { e.preventDefault(); opcoes[(n + opcoes.length) % opcoes.length]?.focus(); };
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); setAberto(false); botao.current?.focus(); }
    else if (e.key === 'ArrowDown') ir(i + 1);
    else if (e.key === 'ArrowUp') ir(i - 1);
    else if (e.key === 'Home') ir(0);
    else if (e.key === 'End') ir(opcoes.length - 1);
  };

  return (
    <>
      <button ref={botao} type="button" aria-label={rotulo} aria-haspopup="menu" aria-expanded={aberto} aria-controls={aberto ? id : undefined}
        onClick={() => setAberto((v) => !v)}
        className="grid h-11 w-11 place-items-center rounded-full text-brand transition hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand md:h-9 md:w-9">
        <Icon name="mais" className="h-5 w-5" />
      </button>
      {aberto && createPortal(
        <div ref={menu} id={id} role="menu" aria-label={rotulo} onKeyDown={teclas}
          style={{ top: pos.top, right: pos.right }}
          className={`fixed z-[60] w-60 rounded-card border border-black/10 bg-white p-1.5 shadow-2xl ${pos.acima ? '-translate-y-full' : ''}`}>
          {itens.map((it) => (
            <button key={it.rotulo} type="button" role="menuitem" disabled={it.disabled}
              onClick={() => { setAberto(false); botao.current?.focus(); it.onSelect(); }}
              className={`flex min-h-11 w-full items-center rounded-control px-3 text-left text-sm hover:bg-surface focus-visible:bg-surface focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 ${it.perigo ? 'text-accent' : 'text-ink'}`}>
              {it.rotulo}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
