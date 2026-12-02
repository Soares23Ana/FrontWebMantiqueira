import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

export type EstadoAcao = 'salvando' | 'ok';

export interface OpcoesAcao<R> {
  /** Muda a tela na hora (atualização otimista). */
  aplicar?: () => void;
  /** Desfaz a mudança da tela se o servidor recusar. */
  reverter?: () => void;
  /** A chamada ao servidor. */
  chamada: () => Promise<R>;
  /** Aviso de sucesso (texto fixo ou montado com a resposta). Sem ele, não aparece aviso. */
  sucesso?: string | ((r: R) => string);
  /** Com isto, o aviso de sucesso ganha o botão "Desfazer". */
  desfazer?: () => void;
  /** Depois do sucesso (ex.: recarregar contadores, sem recarregar a lista). */
  depois?: (r: R) => void;
}

/** Quanto tempo o ✓ fica visível depois de salvar. */
export const TEMPO_CONFIRMACAO = 1500;

/**
 * Ações rápidas do gestor (chaves "Ativo", avançar pedido, encerrar campanha...) com o mesmo comportamento em todas as telas:
 * a tela muda na hora, mostra "salvando", depois um ✓ por 1,5 s; um aviso com "Desfazer" quando faz sentido;
 * se o servidor recusar, volta como estava e mostra o erro. Enquanto salva, a mesma chave não aceita outro clique.
 *
 * Cada ação tem uma chave (ex.: `produto-12`), para várias linhas salvarem ao mesmo tempo sem se misturar.
 */
export function useAcao() {
  const toast = useToast();
  const [estados, setEstados] = useState<Record<string, EstadoAcao>>({});
  const emCurso = useRef(new Set<string>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);

  const limpar = useCallback((chave: string) => setEstados((s) => {
    if (!(chave in s)) return s;
    const n = { ...s };
    delete n[chave];
    return n;
  }), []);

  const executar = useCallback(async <R,>(chave: string, o: OpcoesAcao<R>): Promise<boolean> => {
    if (emCurso.current.has(chave)) return false; // sem clique duplo
    emCurso.current.add(chave);
    clearTimeout(timers.current.get(chave));
    setEstados((s) => ({ ...s, [chave]: 'salvando' }));
    o.aplicar?.();
    try {
      const r = await o.chamada();
      setEstados((s) => ({ ...s, [chave]: 'ok' }));
      timers.current.set(chave, setTimeout(() => limpar(chave), TEMPO_CONFIRMACAO));
      if (o.sucesso) {
        const texto = typeof o.sucesso === 'function' ? o.sucesso(r) : o.sucesso;
        if (o.desfazer) toast(texto, 'success', { acao: { rotulo: 'Desfazer', onClick: o.desfazer } });
        else toast(texto);
      }
      o.depois?.(r);
      return true;
    } catch (e) {
      o.reverter?.();
      limpar(chave);
      toast(errorMessage(e), 'error');
      return false;
    } finally {
      emCurso.current.delete(chave);
    }
  }, [toast, limpar]);

  const estado = useCallback((chave: string): EstadoAcao | undefined => estados[chave], [estados]);
  return { executar, estado };
}
