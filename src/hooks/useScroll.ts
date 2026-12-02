import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

// Re-renderiza o componente a cada quadro de rolagem e devolve a posição atual.
// Com `ativo` falso (celular ou "menos movimento"), não escuta a rolagem e devolve 0: nenhum efeito é aplicado.
export function useScrollY(ativo = true): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!ativo) return;
    let waiting = false;
    const update = () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        setTick((n) => n + 1);
        waiting = false;
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ativo]);
  return ativo ? window.scrollY : 0;
}

// Progresso de 0 a 1 de um elemento atravessando a tela. Com `ativo` falso devolve null (sem efeito).
export function useElementProgress(ref: RefObject<HTMLElement | null>, ativo = true): number | null {
  useScrollY(ativo);
  if (!ativo) return null;
  const el = ref.current;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  const h = window.innerHeight;
  return Math.min(1, Math.max(0, (h - rect.top) / (h + rect.height)));
}
