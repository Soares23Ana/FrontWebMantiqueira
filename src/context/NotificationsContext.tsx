import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from './AuthContext';

interface NotificationsValue {
  /** Notificações do cliente ainda não lidas (0 para visitante e equipe). */
  naoLidas: number;
  /** Pede o contador de novo à API (ex.: depois de marcar como lida). */
  atualizar: () => void;
  /** Atualiza o número na hora, com o valor que a própria API acabou de devolver. */
  definir: (n: number) => void;
}

const NotificationsContext = createContext<NotificationsValue>({ naoLidas: 0, atualizar: () => {}, definir: () => {} });

// Contador do sino do cliente. Atualiza ao trocar de página (como os selos do gestor), sem consultas repetidas no tempo.
// Fica dentro do roteador para saber quando a página muda.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isCliente = user?.tipo === 'cliente';
  const [naoLidas, setNaoLidas] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!isCliente) {
      setNaoLidas(0);
      return;
    }
    let cancelado = false;
    api.get<{ nao_lidas: number }>('/minha-conta/notificacoes/contador')
      .then((d) => !cancelado && setNaoLidas(Math.max(0, Number(d.nao_lidas) || 0)))
      .catch(() => { /* sem contador: o sino fica sem número */ });
    return () => { cancelado = true; };
  }, [isCliente, user?.id, pathname, tick]);

  const atualizar = useCallback(() => setTick((n) => n + 1), []);
  const definir = useCallback((n: number) => setNaoLidas(Math.max(0, n)), []);
  const value = useMemo(() => ({ naoLidas: isCliente ? naoLidas : 0, atualizar, definir }), [isCliente, naoLidas, atualizar, definir]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
