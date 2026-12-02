import { beneficiosFinal } from '../data/paginaInicial';
import { useBlocosHome } from '../hooks/useBlocosHome';
import Reveal from './Reveal';

// Os 3 benefícios vêm de Conteúdo > Página inicial (bloco home.beneficios); campo vazio usa o texto padrão.
export default function Benefits() {
  const { blocos, pronto } = useBlocosHome();
  const beneficios = beneficiosFinal(blocos.beneficios);
  return (
    <div className="relative z-10 bg-surface">
      <section className={`mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-3 md:py-24 ${pronto ? '' : 'invisible'}`}>
        {beneficios.map((b, i) => (
          <Reveal key={i} delay={i * 120}>
            <div className="mb-4 h-1.5 w-12 rounded bg-accent" />
            <h3 className="mb-1 text-xl font-extrabold">{b.titulo}</h3>
            <p className="whitespace-pre-line text-muted">{b.texto}</p>
          </Reveal>
        ))}
      </section>
    </div>
  );
}
