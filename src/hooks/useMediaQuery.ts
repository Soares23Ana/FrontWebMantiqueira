import { useEffect, useState } from 'react';

/** Mesmo ponto do `md:` do Tailwind (768px): do md em diante é o layout de computador. */
export const MQ_DESKTOP = '(min-width: 768px)';
export const MQ_MENOS_MOVIMENTO = '(prefers-reduced-motion: reduce)';

function consultar(query: string, padrao: boolean): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return padrao;
  return window.matchMedia(query).matches;
}

/**
 * true quando a media query vale agora (e acompanha as mudanças, como girar o celular).
 * Sem matchMedia (testes em jsdom), devolve `padrao`.
 */
export function useMediaQuery(query: string, padrao = false): boolean {
  const [vale, setVale] = useState(() => consultar(query, padrao));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setVale(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);
  return vale;
}

/** Layout de computador (md em diante). Sem matchMedia, considera computador (o layout de sempre). */
export const useDesktop = () => useMediaQuery(MQ_DESKTOP, true);

/** Efeitos de rolagem (parallax, zoom) só no computador e só se a pessoa não pediu menos movimento no sistema. */
export function useEfeitosDeRolagem(): boolean {
  const desktop = useDesktop();
  const menosMovimento = useMediaQuery(MQ_MENOS_MOVIMENTO, false);
  return desktop && !menosMovimento;
}
