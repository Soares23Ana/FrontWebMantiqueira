import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { useMediaQuery, MQ_DESKTOP } from '../../hooks/useMediaQuery';
import Icon from '../Icon';
import type { IconName } from '../Icon';

/*
 * Barra de filtros das listas do gestor (Produtos, Pedidos e Clientes).
 * Linha 1: busca larga, botão "Filtros" (popover no computador, gaveta de baixo no celular), ordenação e ações.
 * Linha 2: chips de atenção (uma opção por vez, radiogroup com setas do teclado).
 * Linha 3: resumo ("N produtos · M inativos"), etiquetas removíveis dos filtros e "Limpar filtros".
 * O componente só desenha e cuida da interação: o estado dos filtros fica na tela que o usa.
 */

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
/** Botão neutro da barra (Filtros, Exportar): mesmo tamanho do campo de busca, alvo de 44 px no celular. */
export const BOTAO_BARRA = `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control border border-black/10 bg-white px-3 text-sm font-medium text-ink transition hover:bg-black/5 ${FOCO}`;
/** Select da barra (ordenação) e dos filtros. */
export const SELECT_BARRA = `min-h-11 min-w-0 rounded-control border border-black/10 bg-white px-3 text-sm text-ink ${FOCO}`;

export interface OpcaoAtencao<K extends string> {
  valor: K;
  rotulo: string;
  total?: number;
  /** Classe da cor do ponto (ex.: "bg-amber-500"). O ponto só aparece quando total > 0. */
  cor?: string;
}

export interface Etiqueta {
  id: string;
  rotulo: string;
  onRemover: () => void;
}

interface Props<K extends string> {
  busca: { valor: string; onChange: (valor: string) => void; placeholder: string; placeholderCurto?: string };
  filtros?: {
    /** Quantos filtros estão ligados (selo numérico no botão). */
    ativos: number;
    /** Campos do popover; a tela guarda o rascunho e só aplica em onAplicar. */
    conteudo: ReactNode;
    onAbrir?: () => void;
    onAplicar: () => void;
    onLimpar: () => void;
  };
  ordenacao?: ReactNode;
  acoes?: ReactNode;
  atencao?: { rotulo: string; opcoes: OpcaoAtencao<K>[]; valor: K; onChange: (valor: K) => void };
  resumo?: ReactNode;
  etiquetas?: Etiqueta[];
  onLimparFiltros?: () => void;
}

export default function ManagerFilterBar<K extends string>({ busca, filtros, ordenacao, acoes, atencao, resumo, etiquetas = [], onLimparFiltros }: Props<K>) {
  const desktop = useMediaQuery(MQ_DESKTOP, true);
  return (
    // min-w-0: dentro de grid/flex, deixa a fileira de chips rolar sozinha em vez de alargar a página.
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block w-full min-w-0 md:w-auto md:flex-1">
          <span className="sr-only">{busca.placeholder}</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input type="search" value={busca.valor} onChange={(e) => busca.onChange(e.target.value)}
            placeholder={desktop ? busca.placeholder : busca.placeholderCurto ?? busca.placeholder}
            className="min-h-11 w-full min-w-0 rounded-control border border-black/10 bg-white py-2.5 pl-10 pr-3 text-ink outline-none focus:border-brand" />
        </label>
        {filtros && <BotaoFiltros {...filtros} />}
        {ordenacao && <div className="flex min-w-0 flex-1 md:flex-none">{ordenacao}</div>}
        {acoes}
      </div>

      {atencao && <ChipsAtencao {...atencao} />}

      {(resumo || etiquetas.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {resumo}
          {etiquetas.length > 0 && (
            <ul aria-label="Filtros ligados" className="flex flex-wrap items-center gap-2">
              {etiquetas.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={e.onRemover} aria-label={`Remover filtro ${e.rotulo}`}
                    className={`inline-flex min-h-11 items-center gap-1 rounded-pill bg-brand/10 py-1 pl-3 pr-2 text-xs font-medium text-brand transition hover:bg-brand/20 md:min-h-0 ${FOCO}`}>
                    {e.rotulo}<Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {etiquetas.length > 0 && onLimparFiltros && (
            <button type="button" onClick={onLimparFiltros} className={`min-h-11 rounded-control px-2 text-xs font-extrabold text-brand underline-offset-2 hover:underline md:min-h-0 ${FOCO}`}>
              Limpar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function BotaoFiltros({ ativos, conteudo, onAbrir, onAplicar, onLimpar }: NonNullable<Props<string>['filtros']>) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const fechar = () => { setAberto(false); botao.current?.focus(); };
  return (
    <div className="relative">
      <button ref={botao} type="button" aria-expanded={aberto} aria-haspopup="dialog"
        aria-label={ativos ? `Filtros (${ativos} ligado${ativos > 1 ? 's' : ''})` : 'Filtros'}
        onClick={() => { if (!aberto) onAbrir?.(); setAberto(!aberto); }} className={BOTAO_BARRA}>
        <Icon name="sliders" className="h-4 w-4" />Filtros
        {ativos > 0 && <span aria-hidden="true" className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-xs font-extrabold text-white">{ativos}</span>}
      </button>
      {aberto && (
        <PainelFlutuante titulo="Filtros" onFechar={fechar} rodape={(
          <>
            <button type="button" onClick={() => { onLimpar(); fechar(); }} className={BOTAO_SECUNDARIO}>Limpar</button>
            <button type="button" onClick={() => { onAplicar(); fechar(); }} className={BOTAO_APLICAR}>Aplicar</button>
          </>
        )}>
          {conteudo}
        </PainelFlutuante>
      )}
    </div>
  );
}

export const BOTAO_SECUNDARIO = `min-h-11 flex-1 rounded-control bg-surface px-4 text-sm font-extrabold text-ink hover:bg-black/10 ${FOCO}`;
export const BOTAO_APLICAR = `min-h-11 flex-1 rounded-control bg-brand px-4 text-sm font-extrabold text-white hover:bg-brand-dark ${FOCO}`;

/**
 * Painel de filtros: popover preso ao botão no computador (o pai precisa ser "relative") e gaveta de baixo no celular.
 * Esc, clicar fora e o X fecham (onFechar); o foco vai para o primeiro campo ao abrir.
 */
export function PainelFlutuante({ titulo, onFechar, children, rodape }: { titulo: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  const painel = useRef<HTMLDivElement>(null);
  const tituloId = useId();
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;
  useEffect(() => {
    painel.current?.querySelector<HTMLElement>('[data-foco-inicial], select, input, [role="radio"], button:not([aria-label^="Fechar"])')?.focus();
    const tecla = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  return (
    <>
      {/* Fundo: escurece no celular (gaveta) e fecha ao clicar fora no computador. */}
      <div aria-hidden="true" onClick={onFechar} className="fixed inset-0 z-40 bg-black/40 md:bg-transparent" />
      <div ref={painel} role="dialog" aria-labelledby={tituloId}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-panel bg-white p-5 shadow-2xl md:absolute md:inset-x-auto md:bottom-auto md:right-0 md:top-full md:mt-2 md:w-80 md:rounded-card md:border md:border-black/10 md:p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 id={tituloId} className="font-extrabold text-ink">{titulo}</h3>
          <button type="button" onClick={onFechar} aria-label={`Fechar ${titulo.toLowerCase()}`} className={`grid h-11 w-11 place-items-center rounded-full hover:bg-surface md:h-8 md:w-8 ${FOCO}`}>
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3">{children}</div>
        {rodape && <div className="mt-4 flex gap-2">{rodape}</div>}
      </div>
    </>
  );
}

function ChipsAtencao<K extends string>({ rotulo, opcoes, valor, onChange }: NonNullable<Props<K>['atencao']>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const atual = Math.max(0, opcoes.findIndex((o) => o.valor === valor));
  const faixa = useRef<HTMLDivElement>(null);
  // No celular a faixa rola para o lado: deixa o chip ligado à vista (ex.: abrir a tela já com um filtro pela URL).
  useEffect(() => {
    const f = faixa.current;
    const b = refs.current[atual];
    if (!f || !b || f.scrollWidth <= f.clientWidth) return;
    const fr = f.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    if (br.left < fr.left) f.scrollLeft += br.left - fr.left - 16;
    else if (br.right > fr.right) f.scrollLeft += br.right - fr.right + 16;
  }, [atual, opcoes.map((o) => o.total ?? '').join()]); // as contagens chegam depois e mudam a largura dos chips
  const mover = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let i: number | null = passo ? (atual + passo + opcoes.length) % opcoes.length : null;
    if (e.key === 'Home') i = 0;
    if (e.key === 'End') i = opcoes.length - 1;
    if (i === null) return;
    e.preventDefault();
    onChange(opcoes[i].valor);
    refs.current[i]?.focus();
  };
  return (
    // No celular os chips rolam para o lado dentro da própria faixa (a página não rola).
    <div ref={faixa} role="radiogroup" aria-label={rotulo} onKeyDown={mover} className="sem-barra -mx-1 flex gap-2 overflow-x-auto overflow-y-hidden px-1 py-1 md:flex-wrap md:overflow-visible">
      {opcoes.map((o, i) => {
        const ativo = o.valor === valor;
        return (
          <button key={o.valor} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={ativo} tabIndex={ativo ? 0 : -1}
            onClick={() => onChange(o.valor)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-pill px-3 text-sm font-medium transition md:min-h-9 ${FOCO} ${ativo ? 'bg-brand text-white' : 'bg-white text-ink ring-1 ring-inset ring-black/10 hover:bg-black/5'}`}>
            {!!o.total && o.cor && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${o.cor}`} />}
            {o.rotulo}
            {o.total !== undefined && (
              <span className={`rounded-pill px-1.5 text-xs font-extrabold ${ativo ? 'bg-white/20 text-white' : 'bg-black/5 text-ink/80'}`}>{o.total}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Botão com menu de ações (ex.: Exportar > lista completa, sem foto, sem categoria). */
// soIcone: só o ícone também no computador (o nome fica para leitores de tela e na dica).
export function MenuAcoes({ rotulo, icone, itens, soIcone = false }: { rotulo: string; icone?: IconName; itens: { rotulo: string; onSelect: () => void }[]; soIcone?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!aberto) return;
    caixa.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const itensEl = [...(caixa.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = itensEl.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); setAberto(false); botao.current?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); itensEl[(i + 1) % itensEl.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); itensEl[(i - 1 + itensEl.length) % itensEl.length]?.focus(); }
  };
  return (
    <div ref={caixa} className="relative" onKeyDown={aberto ? teclas : undefined}>
      <button ref={botao} type="button" aria-haspopup="menu" aria-expanded={aberto} aria-controls={aberto ? menuId : undefined}
        onClick={() => setAberto(!aberto)} title={soIcone ? rotulo : undefined} className={`${BOTAO_BARRA} ${soIcone ? 'w-11 px-0' : ''}`}>
        {/* No celular só o ícone (sobra espaço para Filtros e ordenação); o nome continua para leitores de tela. */}
        {icone && <Icon name={icone} className={soIcone ? 'h-5 w-5' : 'h-4 w-4'} />}
        <span className={soIcone ? 'sr-only' : icone ? 'sr-only md:not-sr-only' : ''}>{rotulo}</span>
        {!soIcone && <Icon name="down" className={`h-3.5 w-3.5 text-muted ${icone ? 'hidden md:block' : ''}`} />}
      </button>
      {aberto && (
        <div id={menuId} role="menu" aria-label={rotulo}
          className="absolute right-0 top-full z-40 mt-2 w-60 rounded-card border border-black/10 bg-white p-1.5 shadow-2xl">
          {itens.map((it) => (
            <button key={it.rotulo} type="button" role="menuitem" onClick={() => { setAberto(false); it.onSelect(); }}
              className={`flex min-h-11 w-full items-center rounded-control px-3 text-left text-sm text-ink hover:bg-surface md:min-h-9 ${FOCO}`}>
              {it.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
