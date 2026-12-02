import { Link } from 'react-router-dom';
import { imageUrl } from '../api/client';
import { aberturaFinal } from '../data/paginaInicial';
import { useBlocosHome } from '../hooks/useBlocosHome';
import { useEfeitosDeRolagem } from '../hooks/useMediaQuery';
import { useScrollY } from '../hooks/useScroll';
import Reveal from './Reveal';

interface Floating {
  position: string;
  speed: number;
  rotate: number;
}

// Posição, velocidade e giro de cada uma das 3 fotos flutuantes (as fotos vêm do CMS ou do padrão).
const floating: Floating[] = [
  { position: 'right-[5%] top-[12%] w-56 lg:w-80', speed: 0.25, rotate: -6 },
  { position: 'right-[27%] top-[50%] w-44 lg:w-64', speed: 0.5, rotate: 5 },
  { position: 'right-[3%] bottom-[5%] w-48 lg:w-72', speed: 0.12, rotate: 8 },
];

const BOTAO = 'mt-8 inline-block rounded-cta bg-accent px-8 py-4 font-extrabold transition hover:-translate-y-0.5 hover:brightness-110';

// No computador: tela cheia presa no topo, com parallax. No celular (e com "menos movimento"): altura pelo conteúdo,
// sem sticky e sem efeitos de rolagem. As classes base são do celular; as "md:" mantêm o layout de computador.
// Textos, botão e fotos vêm de Conteúdo > Página inicial (bloco home.abertura); o que estiver vazio usa o padrão.
export default function Hero() {
  const efeitos = useEfeitosDeRolagem();
  const y = useScrollY(efeitos);
  const { blocos, pronto } = useBlocosHome();
  const a = aberturaFinal(blocos.abertura);
  const externo = a.botao && /^https?:\/\//.test(a.botao.link);
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-brand to-brand-dark text-white md:sticky md:top-0 md:h-[100svh] md:min-h-[600px]">
      <div style={efeitos ? { transform: `translateY(${y * 0.1}px)` } : undefined}
        className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-accent/30 blur-3xl" />
      {floating.map((f, i) => (
        <img key={i} src={imageUrl(a.imagens[i])} alt=""
          style={{ transform: `translateY(${y * f.speed}px) rotate(${f.rotate}deg)` }}
          className={`absolute hidden rounded-panel bg-[#fff] p-3 shadow-2xl transition-opacity duration-300 will-change-transform md:block ${pronto ? '' : 'opacity-0'} ${f.position}`} />
      ))}
      <div className="mx-auto flex max-w-6xl items-center px-5 pb-24 pt-14 md:h-full md:pb-0 md:pt-24">
        <div style={efeitos ? { transform: `translateY(${y * -0.15}px)`, opacity: Math.max(0, 1 - y / 600) } : undefined}
          className={`relative z-10 max-w-2xl transition-opacity duration-300 ${pronto ? '' : 'invisible'}`}>
          <Reveal>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight md:text-7xl">{a.titulo}</h1>
          </Reveal>
          <Reveal delay={150}>
            <p className="mt-6 max-w-xl whitespace-pre-line text-lg opacity-90">{a.subtitulo}</p>
          </Reveal>
          <Reveal delay={300}>
            {!a.botao ? (
              <a href="#produtos" onClick={(e) => { e.preventDefault(); document.getElementById('produtos')?.scrollIntoView({ behavior: 'smooth' }); }} className={BOTAO}>
                Ver ofertas
              </a>
            ) : externo ? (
              <a href={a.botao.link} target="_blank" rel="noopener noreferrer" className={BOTAO}>{a.botao.texto}</a>
            ) : (
              <Link to={a.botao.link} className={BOTAO}>{a.botao.texto}</Link>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
