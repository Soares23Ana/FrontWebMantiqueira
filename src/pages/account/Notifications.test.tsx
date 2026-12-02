import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { usuario } = vi.hoisted(() => ({ usuario: { current: { id: 5, nome: 'Loja', tipo: 'cliente' } as { id: number; nome: string; tipo: string } | null } }));

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: usuario.current }) }));

import { api } from '../../api/client';
import { NotificationsProvider, useNotifications } from '../../context/NotificationsContext';
import Notifications from './Notifications';

const notif = (id: number, lida: boolean, id_pedido: number | null = 10 + id) => ({
  id_notificacao: id, id_pedido, mensagem: `Mensagem ${id}`, lida, criado_em: '2026-11-30T15:00:00.000Z',
});

function Contador() {
  const { naoLidas } = useNotifications();
  return <span data-testid="contador">{naoLidas}</span>;
}

function abrir(inicio = '/minha-conta/notificacoes') {
  render(
    <MemoryRouter initialEntries={[inicio]}>
      <NotificationsProvider>
        <Contador />
        <Link to="/outra">outra</Link>
        <Routes>
          <Route path="/minha-conta/notificacoes" element={<Notifications />} />
          <Route path="/minha-conta/pedidos/:id" element={<p>Detalhe do pedido</p>} />
          <Route path="/outra" element={<p>Outra página</p>} />
        </Routes>
      </NotificationsProvider>
    </MemoryRouter>,
  );
}

let naoLidasNoServidor = 2;
beforeEach(() => {
  usuario.current = { id: 5, nome: 'Loja', tipo: 'cliente' };
  naoLidasNoServidor = 2;
  vi.mocked(api.patch).mockReset().mockResolvedValue({});
  vi.mocked(api.post).mockReset().mockResolvedValue({});
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/minha-conta/notificacoes/contador') return { nao_lidas: naoLidasNoServidor };
    if (path === '/minha-conta/notificacoes') {
      return { notificacoes: [notif(1, false), notif(2, false, null), notif(3, true)], nao_lidas: 2, paginacao: { total: 3, pagina: 1, limite: 10, total_paginas: 1 } };
    }
    throw new Error(path);
  });
});

describe('Notificações do cliente', () => {
  it('lista pedido, mensagem, data e lida/não lida', async () => {
    abrir();
    expect(await screen.findByText('Mensagem 1')).toBeInTheDocument();
    expect(screen.getByText('Pedido #11')).toBeInTheDocument();
    expect(screen.getAllByText('Não lida')).toHaveLength(2);
    expect(screen.getAllByText('Lida')).toHaveLength(1);
    expect(screen.getByText('2 não lidas')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/minha-conta/notificacoes', { pagina: 1, limite: 10 });
  });

  it('abrir uma notificação marca como lida (PATCH), baixa o contador e leva ao pedido', async () => {
    abrir();
    await vi.waitFor(() => expect(screen.getByTestId('contador')).toHaveTextContent('2'));
    await userEvent.click(await screen.findByText('Mensagem 1'));
    expect(api.patch).toHaveBeenCalledWith('/minha-conta/notificacoes/1/lida');
    expect(await screen.findByText('Detalhe do pedido')).toBeInTheDocument();
  });

  it('notificação sem pedido só é marcada como lida', async () => {
    abrir();
    await userEvent.click(await screen.findByText('Mensagem 2'));
    expect(api.patch).toHaveBeenCalledWith('/minha-conta/notificacoes/2/lida');
    expect(screen.getByText('1 não lida')).toBeInTheDocument();
    expect(screen.getByTestId('contador')).toHaveTextContent('1');
  });

  it('"Marcar todas como lidas" chama a API e zera o contador', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }));
    expect(api.post).toHaveBeenCalledWith('/minha-conta/notificacoes/marcar-todas-lidas');
    expect(screen.queryAllByText('Não lida')).toHaveLength(0);
    expect(screen.getByTestId('contador')).toHaveTextContent('0');
    expect(screen.getByText('Tudo lido.')).toBeInTheDocument();
  });

  it('o contador é atualizado ao navegar (sem consultas repetidas no tempo)', async () => {
    abrir();
    await vi.waitFor(() => expect(screen.getByTestId('contador')).toHaveTextContent('2'));
    naoLidasNoServidor = 5;
    await userEvent.click(screen.getByRole('link', { name: 'outra' }));
    await vi.waitFor(() => expect(screen.getByTestId('contador')).toHaveTextContent('5'));
    const chamadas = vi.mocked(api.get).mock.calls.filter(([p]) => p === '/minha-conta/notificacoes/contador').length;
    expect(chamadas).toBe(2);
  });

  it('visitante e equipe não consultam o contador', async () => {
    usuario.current = { id: 1, nome: 'Equipe', tipo: 'equipe' };
    abrir('/outra');
    await screen.findByText('Outra página');
    expect(api.get).not.toHaveBeenCalledWith('/minha-conta/notificacoes/contador');
    expect(screen.getByTestId('contador')).toHaveTextContent('0');
  });
});
