import { useRef } from 'react';
import { imageUrl } from '../api/client';
import { faixaFinal, PADRAO_FAIXA } from '../data/paginaInicial';
import { useBlocosHome } from '../hooks/useBlocosHome';
import { useEfeitosDeRolagem } from '../hooks/useMediaQuery';
import { useElementProgress } from '../hooks/useScroll';
import ZoomImage from './ZoomImage';

// Faixa "Tudo para a sua casa e a sua saúde": título e 3 imagens vêm de Conteúdo > Página inicial (bloco home.faixa).
export default function ZoomBanner() {
  const ref = useRef<HTMLElement>(null);
  // No celular (e com "menos movimento") a escala é fixa: o título fica no tamanho normal, sem acompanhar a rolagem.
  const progress = useElementProgress(ref, useEfeitosDeRolagem());
  const scale = progress === null ? 1 : 0.6 + Math.min(progress * 1.8, 1) * 0.4;
  const { blocos, pronto } = useBlocosHome();
  const f = faixaFinal(blocos.faixa);
  return (
    <section ref={ref} className="relative z-10 overflow-hidden bg-brand-dark px-5 py-20 text-center text-white md:py-32">
      <div className={`transition-opacity duration-300 ${pronto ? '' : 'invisible'}`}>
        <h2 style={{ transform: `scale(${scale})` }}
          className="mx-auto mb-12 max-w-4xl md:mb-20 text-4xl font-extrabold leading-tight tracking-tight will-change-transform md:text-7xl">
          {f.titulo}
        </h2>
        <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-3">
          {f.imagens.map((src, i) => (
            <ZoomImage key={i} src={imageUrl(src)} alt={src === PADRAO_FAIXA.imagens[i] ? PADRAO_FAIXA.textosAlternativos[i] : ''} />
          ))}
        </div>
      </div>
    </section>
  );
}
