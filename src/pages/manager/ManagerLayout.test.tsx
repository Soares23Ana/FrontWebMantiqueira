import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../../context/AuthContext', () => ({ useUsuarioOpcional: () => undefined, useAuth: () => ({ user: { nome: 'Ana', pode_gerenciar_equipe: false }, logout: vi.fn() }) }));
vi.mock('../../components/ThemeToggle', () => ({ default: () => null }));

import { api } from '../../api/client';
import ManagerLayout from './ManagerLayout';

const abrir = (url = '/gestor') => render(
  <RouterProvider router={createMemoryRouter([{ path: '/gestor', element: <ManagerLayout />, children: [{ index: true, element: null }, { path: 'produtos', element: <p>Tela de produtos</p> }] }], { initialEntries: [url] })} />,
);
const item = (nome: RegExp) => screen.getByRole('link', { name: nome });
const itemPedidos = () => screen.getByRole('link', { name: /^Pedidos/ });

beforeEach(() => { vi.mocked(api.get).mockReset(); localStorage.clear(); });

describe('Cabeçalho da área do gestor', () => {
  it('não tem mais o selo "GESTOR", mas o cabeçalho tem rótulo acessível e mantém logo, usuário, Ver loja e Sair', async () => {
    vi.mocked(api.get).mockResolvedValue({ pedidos_pendentes: 0, estoque_baixo: 0, clientes_novos_7_dias: 0 });
    abrir();
    const cabecalho = await screen.findByRole('banner', { name: 'Área do gestor' });
    expect(within(cabecalho).queryByText(/^gestor$/i)).not.toBeInTheDocument();
    expect(within(cabecalho).getByRole('link', { name: 'Painel do gestor' })).toBeInTheDocument();
    expect(within(cabecalho).getByText('Ana')).toBeInTheDocument();
    expect(within(cabecalho).getByRole('link', { name: 'Ver loja' })).toBeInTheDocument();
    expect(within(cabecalho).getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });
});

describe('Menu do gestor: selo de Pedidos', () => {
  it('usa pedidos_novos, não pedidos_pendentes', async () => {
    vi.mocked(api.get).mockResolvedValue({ pedidos_pendentes: 7, pedidos_novos: 2, estoque_baixo: 0, clientes_novos_7_dias: 0 });
    abrir();
    expect(await within(itemPedidos()).findByRole('img', { name: '2 pedidos novos' })).toHaveTextContent('2');
    expect(within(itemPedidos()).getByRole('img')).toHaveAttribute('title', '2 pedidos novos');
    expect(within(itemPedidos()).queryByText('7')).not.toBeInTheDocument();
  });

  it('sem pedidos_novos na resposta (API antiga) não mostra selo', async () => {
    vi.mocked(api.get).mockResolvedValue({ pedidos_pendentes: 7, estoque_baixo: 0, clientes_novos_7_dias: 0 });
    abrir();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(within(itemPedidos()).queryByText('7')).not.toBeInTheDocument();
  });
});

describe('Menu do gestor: selos padronizados', () => {
  const contadores = (extra: Record<string, unknown>) => vi.mocked(api.get).mockResolvedValue({ pedidos_pendentes: 0, estoque_baixo: 0, clientes_novos_7_dias: 0, ...extra });

  it('número de 2 dígitos e "99+" a partir de 100, sem cortar', async () => {
    contadores({ pedidos_novos: 120 });
    abrir();
    const selo = await within(itemPedidos()).findByRole('img', { name: '120 pedidos novos' });
    expect(selo).toHaveTextContent('99+');
    expect(selo).toHaveClass('min-w-5', 'whitespace-nowrap', 'shrink-0');
  });

  it('nenhum selo com 0', async () => {
    contadores({ pedidos_novos: 0, estoque_baixo: 0, redefinicoes_pendentes: 0, carrinhos_abandonados: 0 });
    abrir();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.getByRole('navigation', { name: 'Menu do gestor' }).querySelectorAll('[role="img"]')).toHaveLength(0);
  });

  it('Clientes: só os pedidos de nova senha (laranja, pendência) com dica; cadastros novos não entram no selo', async () => {
    contadores({ redefinicoes_pendentes: 2, clientes_novos_7_dias: 5 });
    abrir();
    const selo = await within(item(/^Clientes/)).findByRole('img', { name: '2 pedidos de nova senha' });
    expect(selo).toHaveTextContent('2');
    expect(selo).toHaveClass('bg-amber-100');
  });

  it('Produtos: vermelho com o total antes da primeira visita; some ao visitar; volta só com a diferença ("+2")', async () => {
    contadores({ estoque_baixo: 13 });
    const primeira = abrir();
    expect(await within(item(/^Produtos/)).findByRole('img', { name: '13 produtos para repor estoque' })).toHaveClass('bg-accent');
    primeira.unmount();

    const naTela = abrir('/gestor/produtos');
    await screen.findByText('Tela de produtos');
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled());
    await vi.waitFor(() => expect(within(item(/^Produtos/)).queryByRole('img')).toBeNull());
    naTela.unmount();

    contadores({ estoque_baixo: 15 });
    const depois = abrir();
    const selo = await within(item(/^Produtos/)).findByRole('img', { name: '2 produtos novos para repor estoque desde a sua última visita' });
    expect(selo).toHaveTextContent('+2');
    depois.unmount();

    // Diminuiu: o selo some e a contagem vista desce (um aumento depois conta a partir dela).
    contadores({ estoque_baixo: 9 });
    const menos = abrir();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled());
    await vi.waitFor(() => expect(localStorage.getItem('mantiqueira:visto:repor-estoque:anonimo')).toBe('9'));
    expect(within(item(/^Produtos/)).queryByRole('img')).toBeNull();
    menos.unmount();
    contadores({ estoque_baixo: 10 });
    abrir();
    expect(await within(item(/^Produtos/)).findByRole('img', { name: '1 produto novo para repor estoque desde a sua última visita' })).toHaveTextContent('+1');
  });
});
