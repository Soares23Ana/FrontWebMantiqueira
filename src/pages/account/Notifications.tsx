import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../../api/client';
import Pagination from '../../components/manager/Pagination';
import { Empty, ErrorState, Loading } from '../../components/State';
import { useNotifications } from '../../context/NotificationsContext';
import { useToast } from '../../context/ToastContext';
import { useApi } from '../../hooks/useApi';
import { formatDateTime } from '../../utils/format';
import type { Notificacao, NotificacoesResposta } from '../../types';

// Avisos do site sobre os pedidos do cliente (a equipe também pode avisar pelo WhatsApp).
// Abrir uma notificação marca como lida; "Marcar todas como lidas" limpa o sino de uma vez.
export default function Notifications() {
  const navigate = useNavigate();
  const toast = useToast();
  const { definir, atualizar } = useNotifications();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const { data, loading, error, reload, setData } = useApi(
    () => api.get<NotificacoesResposta>('/minha-conta/notificacoes', { pagina: page, limite: pageSize }),
    [page, pageSize],
  );

  // Marca na tela na hora; se a API recusar, recarrega a lista e o contador.
  const abrir = (n: Notificacao) => {
    if (!n.lida && data) {
      const naoLidas = Math.max(0, data.nao_lidas - 1);
      definir(naoLidas);
      setData((d) => d && {
        ...d,
        nao_lidas: naoLidas,
        notificacoes: d.notificacoes.map((x) => (x.id_notificacao === n.id_notificacao ? { ...x, lida: true } : x)),
      });
      api.patch(`/minha-conta/notificacoes/${n.id_notificacao}/lida`).catch(() => { reload(); atualizar(); });
    }
    if (n.id_pedido) navigate(`/minha-conta/pedidos/${n.id_pedido}`);
  };

  const marcarTodas = async () => {
    setMarcandoTodas(true);
    try {
      await api.post('/minha-conta/notificacoes/marcar-todas-lidas');
      setData((d) => d && { ...d, nao_lidas: 0, notificacoes: d.notificacoes.map((n) => ({ ...n, lida: true })) });
      definir(0);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setMarcandoTodas(false);
    }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          {data ? (data.nao_lidas > 0 ? `${data.nao_lidas} não ${data.nao_lidas === 1 ? 'lida' : 'lidas'}` : 'Tudo lido.') : 'Avisos sobre os seus pedidos.'}
        </p>
        {data && data.nao_lidas > 0 && (
          <button onClick={marcarTodas} disabled={marcandoTodas}
            className="min-h-11 rounded-control bg-white px-5 py-2 text-sm font-extrabold text-brand ring-1 ring-black/10 hover:bg-surface disabled:opacity-50">
            {marcandoTodas ? 'Marcando...' : 'Marcar todas como lidas'}
          </button>
        )}
      </div>
      {loading && !data && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.notificacoes.length === 0 && (
        <Empty>Você ainda não tem notificações. Quando o andamento de um pedido mudar, o aviso aparece aqui.</Empty>
      )}
      {data && data.notificacoes.length > 0 && (
        <div className="overflow-hidden rounded-card bg-white">
          <ul className="divide-y divide-black/10">
            {data.notificacoes.map((n) => (
              <li key={n.id_notificacao}>
                <button type="button" onClick={() => abrir(n)} data-lida={n.lida}
                  className={`flex w-full items-start gap-3 p-4 text-left transition hover:bg-surface ${n.lida ? '' : 'bg-brand/5'}`}>
                  <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.lida ? 'bg-transparent' : 'bg-accent'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {n.id_pedido && <b>Pedido #{n.id_pedido}</b>}
                      <span className="text-xs text-muted">{formatDateTime(n.criado_em)}</span>
                      <span className={`rounded-pill px-2 py-0.5 text-xs font-extrabold ${n.lida ? 'bg-surface text-muted' : 'bg-accent/10 text-accent'}`}>
                        {n.lida ? 'Lida' : 'Não lida'}
                      </span>
                    </span>
                    {n.titulo && <span className="mt-1 block font-medium">{n.titulo}</span>}
                    <span className={`mt-1 block break-words ${n.lida ? 'text-muted' : ''}`}>{n.mensagem}</span>
                    {n.id_pedido && <span className="mt-1 block text-sm font-extrabold text-brand">Ver pedido</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={pageSize} total={data.paginacao.total} onPageChange={setPage}
            onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />
        </div>
      )}
    </>
  );
}
