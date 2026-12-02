import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { imageUrl } from '../api/client';
import { paineisFinais } from '../data/paletaMarcas';
import { useBlocosHome } from '../hooks/useBlocosHome';
import Reveal from './Reveal';
import TextRoll from './TextRoll';
import ZoomImage from './ZoomImage';

/**
 * Tamanho do nome: cabe na largura da coluna sem quebrar no hífen. Usa a largura do próprio bloco (unidade cqi) e o
 * número de letras, com teto de 3rem no celular e 6rem no computador.
 */
export function estiloNome(nome: string): CSSProperties {
  const maior = Math.max(...nome.split(' ').map((p) => p.length), 1);
  return { fontSize: `min(var(--teto), ${(100 / (maior * 0.64)).toFixed(2)}cqi)` };
}

// No computador, cada painel sobe e cobre o anterior (position: sticky, tela cheia). No celular, os painéis ficam um
// embaixo do outro, com altura natural (as classes base são do celular; as "md:" mantêm o layout de computador).
// Marcas, textos, cores e fotos vêm de Conteúdo > Página inicial (home.marcas); sem configuração, os de src/data/brands.ts.
export default function BrandPanels() {
  const { blocos, pronto } = useBlocosHome();
  const paineis = paineisFinais(blocos.marcas?.itens);
  // O fundo é o mesmo azul da faixa de cima (ZoomBanner): assim os cantos arredondados do primeiro painel encaixam sem mostrar outra cor.
  return (
    <section className={`relative z-10 bg-brand-dark ${pronto ? '' : 'invisible'}`}>
      {paineis.map((p, i) => (
        <article key={p.slug} style={{ ...p.estilo, zIndex: i + 1 }}
          className={`relative grid items-center rounded-t-section px-5 py-16 md:sticky md:top-0 md:min-h-[100svh] md:py-24 ${p.classe}`}>
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 md:grid-cols-[1.2fr_1fr]">
            <Reveal>
              <div className="@container min-w-0">
                <h2 style={estiloNome(p.nome)}
                  className="group/roll cursor-default font-extrabold leading-none tracking-tight [--teto:3rem] md:[--teto:6rem]">
                  <TextRoll>{p.nome}</TextRoll>
                </h2>
              </div>
              {p.texto && <p className="mb-8 mt-5 max-w-sm whitespace-pre-line text-lg opacity-90">{p.texto}</p>}
              <Link to={`/marca/${p.slug}`}
                className={`${p.texto ? '' : 'mt-8 '}inline-block rounded-cta px-7 py-3 font-extrabold transition hover:-translate-y-0.5 ${p.textoEscuro ? 'bg-[#141a3f] text-white' : 'bg-white text-[#2b3990] dark:text-white'}`}>
                Ver produtos
              </Link>
            </Reveal>
            <ZoomImage src={imageUrl(p.imagem)} alt={p.nome} className="mx-auto w-full max-w-xs" />
          </div>
        </article>
      ))}
    </section>
  );
}
