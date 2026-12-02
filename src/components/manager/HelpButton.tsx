import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { baixarArquivo, errorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type { AjudaTela } from '../../data/ajuda';
import Icon from '../Icon';

/**
 * Botão "?" redondo no canto de baixo à direita. Abre um painel lateral (no celular, uma gaveta de baixo para cima)
 * com as perguntas da tela num acordeão acessível: setas, Home e End movem entre as perguntas; Esc fecha e devolve o foco.
 */
export default function HelpButton({ ajuda }: { ajuda: AjudaTela }) {
  const [aberto, setAberto] = useState(false);
  const [aberta, setAberta] = useState<number | null>(0);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const id = useId();

  // Nova tela, nova ajuda: começa com a primeira pergunta aberta.
  useEffect(() => { setAberta(0); }, [ajuda]);

  useEffect(() => {
    if (!aberto) return;
    painel.current?.querySelector<HTMLElement>('[data-pergunta]')?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aberto]);

  const fechar = () => {
    setAberto(false);
    requestAnimationFrame(() => botao.current?.focus());
  };

  // Foco preso no painel (Tab e Shift+Tab dão a volta) e setas entre as perguntas.
  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    const caixa = painel.current;
    if (!caixa) return;
    if (e.key === 'Tab') {
      const focaveis = [...caixa.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')];
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo?.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro?.focus(); }
      return;
    }
    const perguntas = [...caixa.querySelectorAll<HTMLElement>('[data-pergunta]')];
    const i = perguntas.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const ir = (n: number) => { e.preventDefault(); perguntas[(n + perguntas.length) % perguntas.length]?.focus(); };
    if (e.key === 'ArrowDown') ir(i + 1);
    else if (e.key === 'ArrowUp') ir(i - 1);
    else if (e.key === 'Home') ir(0);
    else if (e.key === 'End') ir(perguntas.length - 1);
  };

  const baixar = async (caminho: string, arquivo: string) => {
    try { await baixarArquivo(caminho, arquivo); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <>
      <button ref={botao} type="button" onClick={() => setAberto(true)} aria-haspopup="dialog" aria-expanded={aberto}
        aria-label={`Ajuda: ${ajuda.titulo}`} title="Ajuda"
        className="fixed bottom-5 right-5 z-20 grid h-12 w-12 place-items-center rounded-full bg-brand text-xl font-extrabold text-white shadow-lg ring-2 ring-white transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:ring-[#141a3f] print:hidden">
        ?
      </button>
      {aberto && (
        <div className="fixed inset-0 z-40 bg-black/40" onClick={fechar}>
          <div ref={painel} role="dialog" aria-modal="true" aria-labelledby={`${id}-titulo`} onKeyDown={aoTeclar} onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-panel bg-white shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[26rem] md:rounded-none md:rounded-l-panel">
            <div className="flex items-center justify-between gap-3 border-b border-black/10 px-5 py-4">
              <h2 id={`${id}-titulo`} className="text-lg font-extrabold">Ajuda: {ajuda.titulo}</h2>
              <button type="button" aria-label="Fechar a ajuda" onClick={fechar} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface">
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-3 py-3">
              {ajuda.perguntas.map((p, i) => {
                const expandida = aberta === i;
                return (
                  <div key={p.pergunta} className="border-b border-black/10 last:border-b-0">
                    <h3>
                      <button type="button" data-pergunta id={`${id}-p${i}`} aria-expanded={expandida} aria-controls={`${id}-r${i}`}
                        onClick={() => setAberta(expandida ? null : i)}
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 py-3 text-left font-extrabold hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand">
                        <span>{p.pergunta}</span>
                        <Icon name="down" className={`h-4 w-4 shrink-0 text-muted transition ${expandida ? 'rotate-180' : ''}`} />
                      </button>
                    </h3>
                    <div id={`${id}-r${i}`} role="region" aria-labelledby={`${id}-p${i}`} hidden={!expandida} className="space-y-2 px-2 pb-4 text-sm text-ink">
                      {p.resposta.map((t) => <p key={t}>{t}</p>)}
                      {p.link && <Link to={p.link.para} onClick={() => setAberto(false)} className="inline-flex min-h-11 items-center font-extrabold text-brand underline-offset-2 hover:underline">{p.link.rotulo}</Link>}
                      {p.baixar && (
                        <button type="button" onClick={() => p.baixar && baixar(p.baixar.caminho, p.baixar.arquivo)}
                          className="inline-flex min-h-11 items-center gap-1 font-extrabold text-brand underline-offset-2 hover:underline">
                          <Icon name="download" className="h-4 w-4" />{p.baixar.rotulo}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
