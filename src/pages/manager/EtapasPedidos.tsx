import { useEffect, useRef } from 'react';
import Icon from '../../components/Icon';
import { STATUS_FLUXO } from '../../types';
import type { StatusPedido } from '../../types';

import type { ContagensPedidos } from '../../utils/contagens';

/** Resposta de GET /pedidos/contagens (período e busca; ignora status, visto e parado). */
export type { ContagensPedidos };

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const plural = (n: number) => `${n} ${n === 1 ? 'pedido' : 'pedidos'}`;

/**
 * Faixa de etapas da tela de Pedidos, na ordem do fluxo: nome e número grande. Clicar escolhe a etapa; clicar de novo na
 * ativa volta para "Todos". Só "Aguardando Separação" ganha um destaque suave quando tem pedidos (é por onde a equipe
 * começa). "Cancelados" é um cartão pequeno e apagado no fim da faixa. No celular a faixa rola para o lado dentro dela.
 */
export default function EtapasPedidos({ contagens, valor, onChange }: {
  contagens: ContagensPedidos | undefined; valor: StatusPedido | null; onChange: (s: StatusPedido | null) => void;
}) {
  const faixa = useRef<HTMLOListElement>(null);
  const alternar = (s: StatusPedido) => onChange(valor === s ? null : s);

  // No celular, deixa a etapa ativa à vista (ex.: abrir com ?status= na URL).
  useEffect(() => {
    const f = faixa.current;
    const b = f?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!f || !b || f.scrollWidth <= f.clientWidth) return;
    const fr = f.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    if (br.left < fr.left) f.scrollLeft += br.left - fr.left - 16;
    else if (br.right > fr.right) f.scrollLeft += br.right - fr.right + 16;
  }, [valor]);

  const cartao = (s: StatusPedido, pequeno = false) => {
    const n = contagens?.por_status?.[s];
    const ativo = valor === s;
    const destaque = !ativo && s === 'Aguardando Separação' && !!n && n > 0;
    const cor = ativo
      ? 'border-brand bg-brand text-white shadow-md'
      : destaque
        ? 'border-accent/50 bg-white text-ink hover:bg-accent/5'
        : pequeno
          ? 'border-black/10 bg-surface text-muted hover:border-brand/40'
          : 'border-black/10 bg-white text-ink hover:border-brand/40 hover:bg-brand/5';
    return (
      <button type="button" aria-pressed={ativo} onClick={() => alternar(s)}
        aria-label={n === undefined ? s : `${pequeno ? 'Cancelados' : s}: ${plural(n)}`}
        className={`flex h-full min-h-11 w-full min-w-0 flex-col items-start justify-between rounded-card border px-3 py-2.5 text-left transition ${FOCO} ${cor}`}>
        <span className={`flex items-center gap-1.5 whitespace-nowrap text-xs font-medium leading-snug md:whitespace-normal xl:text-[13px] ${ativo ? 'text-white/90' : 'text-muted'}`}>
          {destaque && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
          {pequeno ? 'Cancelados' : s}
        </span>
        <span className={`mt-0.5 font-extrabold leading-tight tabular-nums ${pequeno ? 'text-xl md:text-2xl' : 'text-2xl md:text-3xl'}`}>{n ?? '—'}</span>
      </button>
    );
  };

  return (
    <ol ref={faixa} aria-label="Etapas do pedido" className="sem-barra -mx-1 flex min-w-0 snap-x items-stretch gap-2 overflow-x-auto overflow-y-hidden px-1 py-1 md:gap-0 md:overflow-visible">
      {STATUS_FLUXO.map((s, i) => (
        <li key={s} className="flex shrink-0 snap-start items-stretch md:min-w-0 md:flex-1 md:basis-0">
          {cartao(s)}
          {/* Conector discreto entre as etapas, só no computador. */}
          {i < STATUS_FLUXO.length - 1 && (
            <span aria-hidden="true" className="hidden w-5 shrink-0 items-center justify-center text-muted opacity-60 md:flex">
              <Icon name="right" className="h-4 w-4" />
            </span>
          )}
        </li>
      ))}
      <li className="flex shrink-0 snap-start items-stretch md:ml-4 md:w-28">{cartao('Cancelado', true)}</li>
    </ol>
  );
}
