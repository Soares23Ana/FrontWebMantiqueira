import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';

type Kind = 'success' | 'error' | 'info';
export interface AcaoToast {
  rotulo: string;
  onClick: () => void;
}
interface Toast {
  id: number;
  text: string;
  kind: Kind;
  acao?: AcaoToast;
}
type MostrarToast = (text: string, kind?: Kind, opcoes?: { acao?: AcaoToast }) => void;

const ToastContext = createContext<MostrarToast>(() => {});

// Avisos rápidos no canto da tela ("Adicionado ao carrinho", "Status atualizado"...).
// Com `acao` (ex.: "Desfazer"), o aviso ganha um botão e fica um pouco mais na tela (7 s).
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const fechar = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const show = useCallback<MostrarToast>((text, kind = 'success', opcoes) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, text, kind, acao: opcoes?.acao }]);
    setTimeout(() => fechar(id), opcoes?.acao ? 7000 : 4000);
  }, [fechar]);

  const styles: Record<Kind, string> = {
    success: 'bg-brand-dark text-white',
    error: 'bg-accent text-white',
    info: 'bg-white text-ink ring-1 ring-black/10',
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-24 left-1/2 z-50 grid w-[min(92vw,26rem)] -translate-x-1/2 gap-2">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={`flex items-center gap-3 rounded-card px-4 py-3 text-sm font-medium shadow-xl ${styles[t.kind]}`}>
            <p className="min-w-0 flex-1">{t.text}</p>
            {t.acao && (
              <button type="button" onClick={() => { fechar(t.id); t.acao?.onClick(); }}
                className="pointer-events-auto -my-2 -mr-2 min-h-11 shrink-0 rounded-control px-3 font-extrabold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-current">
                {t.acao.rotulo}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
