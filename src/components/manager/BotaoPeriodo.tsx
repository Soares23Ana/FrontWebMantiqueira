import { useRef, useState } from 'react';
import Icon from '../Icon';
import { formatDateOnly } from '../../utils/format';
import { ATALHOS_PERIODO, ROTULO_PERIODO } from '../../utils/periodo';
import type { AtalhoPeriodo } from '../../utils/periodo';
import { BOTAO_APLICAR, BOTAO_BARRA, BOTAO_SECUNDARIO, PainelFlutuante } from './ManagerFilterBar';

export interface Periodo {
  atalho: AtalhoPeriodo | null;
  /** Só no personalizado (os atalhos calculam as datas na hora). */
  de: string;
  ate: string;
}

export const SEM_PERIODO: Periodo = { atalho: null, de: '', ate: '' };

/** Texto do período ligado: "7 dias", "01/11/2026 a 15/11/2026", "desde 01/11/2026"... */
export function descreverPeriodo(p: Periodo): string {
  if (!p.atalho) return '';
  if (p.atalho !== 'personalizado') return ROTULO_PERIODO[p.atalho];
  if (p.de && p.ate) return p.de === p.ate ? formatDateOnly(p.de) : `${formatDateOnly(p.de)} a ${formatDateOnly(p.ate)}`;
  return p.de ? `desde ${formatDateOnly(p.de)}` : `até ${formatDateOnly(p.ate)}`;
}

const CAMPO_DATA = 'mt-1 min-h-11 w-full rounded-control border border-black/10 bg-white px-3 text-sm text-ink';
const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/**
 * "Período ▾": atalhos (Hoje, 7 dias, 30 dias, Este mês) aplicam na hora; "Personalizado" mostra De/Até com "Aplicar".
 * Popover no computador, gaveta no celular (PainelFlutuante).
 */
export default function BotaoPeriodo({ valor, onChange }: { valor: Periodo; onChange: (p: Periodo) => void }) {
  const [aberto, setAberto] = useState(false);
  const [personalizando, setPersonalizando] = useState(false);
  const [rascunho, setRascunho] = useState({ de: '', ate: '' });
  const [erro, setErro] = useState('');
  const botao = useRef<HTMLButtonElement>(null);
  const texto = descreverPeriodo(valor);

  const abrir = () => {
    setPersonalizando(valor.atalho === 'personalizado');
    setRascunho({ de: valor.de, ate: valor.ate });
    setErro('');
    setAberto(true);
  };
  const fechar = () => { setAberto(false); botao.current?.focus(); };
  const escolher = (a: AtalhoPeriodo) => {
    if (a === 'personalizado') { setPersonalizando(true); setErro(''); return; }
    onChange({ atalho: a, de: '', ate: '' });
    fechar();
  };
  const aplicar = () => {
    if (!rascunho.de && !rascunho.ate) { setErro('Escolha pelo menos uma data.'); return; }
    if (rascunho.de && rascunho.ate && rascunho.de > rascunho.ate) { setErro('A data “De” precisa ser antes da data “Até”.'); return; }
    onChange({ atalho: 'personalizado', ...rascunho });
    fechar();
  };
  const marcado = personalizando ? 'personalizado' : valor.atalho;

  return (
    <div className="relative">
      <button ref={botao} type="button" aria-haspopup="dialog" aria-expanded={aberto} aria-label={texto ? `Período: ${texto}` : 'Período'}
        onClick={() => (aberto ? fechar() : abrir())}
        className={`${BOTAO_BARRA} ${texto ? 'border-brand/40 bg-brand/5 text-brand' : ''}`}>
        <Icon name="calendar" className="h-4 w-4" />
        <span className="max-w-[11rem] truncate">{texto || 'Período'}</span>
        <Icon name="down" className="h-3.5 w-3.5 text-muted" />
      </button>
      {aberto && (
        <PainelFlutuante titulo="Período" onFechar={fechar} rodape={personalizando ? (
          <>
            <button type="button" onClick={() => setPersonalizando(false)} className={BOTAO_SECUNDARIO}>Voltar</button>
            <button type="button" onClick={aplicar} className={BOTAO_APLICAR}>Aplicar</button>
          </>
        ) : valor.atalho ? (
          <button type="button" onClick={() => { onChange(SEM_PERIODO); fechar(); }} className={BOTAO_SECUNDARIO}>Qualquer data</button>
        ) : undefined}>
          <div role="radiogroup" aria-label="Atalhos de período" className="grid grid-cols-2 gap-2">
            {ATALHOS_PERIODO.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={marcado === a} onClick={() => escolher(a)}
                data-foco-inicial={marcado === a || (!marcado && a === 'hoje') ? '' : undefined}
                className={`min-h-11 rounded-control px-3 text-sm font-medium transition ${FOCO} ${a === 'personalizado' ? 'col-span-2' : ''} ${marcado === a ? 'bg-brand text-white' : 'bg-white text-ink ring-1 ring-inset ring-black/10 hover:bg-black/5'}`}>
                {ROTULO_PERIODO[a]}
              </button>
            ))}
          </div>
          {personalizando && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm font-medium text-ink">De
                <input type="date" value={rascunho.de} max={rascunho.ate || undefined} onChange={(e) => setRascunho({ ...rascunho, de: e.target.value })} className={CAMPO_DATA} />
              </label>
              <label className="block text-sm font-medium text-ink">Até
                <input type="date" value={rascunho.ate} min={rascunho.de || undefined} onChange={(e) => setRascunho({ ...rascunho, ate: e.target.value })} className={CAMPO_DATA} />
              </label>
              {erro && <p role="alert" className="col-span-2 text-sm text-accent">{erro}</p>}
            </div>
          )}
        </PainelFlutuante>
      )}
    </div>
  );
}
