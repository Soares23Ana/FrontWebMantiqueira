import { useRef } from 'react';
import { useEfeitosDeRolagem } from '../hooks/useMediaQuery';
import { useElementProgress } from '../hooks/useScroll';

interface Props {
  src: string;
  alt: string;
  className?: string;
}

// Imagem que aumenta de tamanho conforme a página rola (só no computador; no celular fica no tamanho normal).
export default function ZoomImage({ src, alt, className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const progress = useElementProgress(ref, useEfeitosDeRolagem());
  return (
    <div ref={ref} style={progress === null ? undefined : { transform: `scale(${0.75 + progress * 0.4})` }}
      className={`rounded-panel bg-[#fff] p-3 shadow-2xl will-change-transform ${className}`}>
      <img src={src} alt={alt} className="mx-auto max-h-80 w-full object-contain" />
    </div>
  );
}
