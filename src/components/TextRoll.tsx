const PASSO = 0.035; // atraso entre letras (s), a partir do centro da palavra

// Folga em cima (acentos: "é", "Ã") e embaixo (pernas: g, q, p), dentro do recorte. As letras que saem e as que entram
// andam a altura da letra mais as duas folgas, então nenhuma sobra fica visível no recorte em nenhum estado.
const FOLGA = 'py-[0.18em]';
const SAI = 'group-hover/roll:-translate-y-[1.4em]';
const ENTRA = 'translate-y-[1.4em] group-hover/roll:translate-y-0';

// Efeito "rolar": ao passar o mouse, cada letra sobe e é substituída pela mesma letra vinda de baixo.
// Só CSS (sem biblioteca). Inspirado em Skiper UI. O elemento pai precisa ter a classe "group/roll".
function Letras({ palavra, entrando }: { palavra: string; entrando: boolean }) {
  const n = palavra.length;
  return (
    <>
      {palavra.split('').map((l, i) => (
        <span key={i} style={{ transitionDelay: `${PASSO * Math.abs(i - (n - 1) / 2)}s` }}
          className={`inline-block leading-none transition-transform duration-300 ease-in-out motion-reduce:transition-none ${entrando ? ENTRA : SAI}`}>{l}</span>
      ))}
    </>
  );
}

/**
 * Nome com o efeito. Só quebra linha nos espaços (nunca no hífen: "Kimberly-Clark" fica inteiro); quem usa ajusta o
 * tamanho da fonte para caber (ver BrandPanels).
 */
export default function TextRoll({ children }: { children: string }) {
  const palavras = children.split(/( )/).filter(Boolean);
  return (
    <span aria-label={children} role="img" className="inline">
      {palavras.map((palavra, i) => palavra === ' ' ? ' ' : (
        <span key={i} aria-hidden="true" data-recorte
          className={`relative -my-[0.18em] inline-block overflow-hidden whitespace-nowrap align-top ${FOLGA}`}>
          <span className="block"><Letras palavra={palavra} entrando={false} /></span>
          <span className={`absolute inset-0 block ${FOLGA}`}><Letras palavra={palavra} entrando /></span>
        </span>
      ))}
    </span>
  );
}
