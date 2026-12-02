import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { estado } = vi.hoisted(() => ({ estado: { user: null as null | { id: number; tipo: 'cliente' | 'equipe' } } }));

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: estado.user }) }));
vi.mock('./StoreContext', () => ({ useStore: () => ({ selos: new Map() }) }));
vi.mock('../utils/events', () => ({ track: vi.fn() }));
vi.mock('../components/Reveal', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import { api } from '../api/client';
import ProductCard from '../components/ProductCard';
import { CartProvider, useCart } from './CartContext';

const PRODUTO = {
  id_produto: 3, sku: 'S3', nome: 'Sabonete', descricao: null, destaques: null, imagem_url: null, categoria: null, marca: null,
  multiplo_venda: 6, disponibilidade: 'disponivel' as const,
};

function Itens() {
  const { items, favIds } = useCart();
  return <p data-testid="itens">{items.length} itens, {favIds.length} favoritos</p>;
}
function Onde() {
  const l = useLocation();
  return <p data-testid="onde">{l.pathname} {(l.state as { from?: string } | null)?.from ?? ''}</p>;
}

const abrir = () => render(
  <MemoryRouter initialEntries={['/produtos']}>
    <CartProvider>
      <Routes>
        <Route path="/produtos" element={<><ProductCard product={PRODUTO} /><Itens /></>} />
        <Route path="/entrar" element={<Onde />} />
      </Routes>
    </CartProvider>
  </MemoryRouter>,
);

beforeEach(() => {
  estado.user = null;
  localStorage.clear();
  vi.mocked(api.get).mockReset();
  vi.mocked(api.put).mockReset().mockResolvedValue({});
});

describe('Carrinho e favoritos só com login', () => {
  it('não lê nem guarda carrinho/favoritos no navegador e apaga as cópias antigas', () => {
    localStorage.setItem('mantiqueira.carrinho', JSON.stringify([{ id_produto: 1, quantidade: 6, nome: 'X', imagem_url: null, multiplo_venda: 6 }]));
    localStorage.setItem('mantiqueira.favoritos', JSON.stringify([1, 2]));
    abrir();
    expect(screen.getByTestId('itens')).toHaveTextContent('0 itens, 0 favoritos');
    expect(localStorage.getItem('mantiqueira.carrinho')).toBeNull();
    expect(localStorage.getItem('mantiqueira.favoritos')).toBeNull();
  });

  it('visitante que toca em "Adicionar ao carrinho" vai para o login e volta para a mesma página', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/entrar /produtos');
    expect(localStorage.getItem('mantiqueira.carrinho')).toBeNull();
  });

  it('visitante que toca no coração vai para o login', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar aos favoritos' }));
    expect(screen.getByTestId('onde')).toHaveTextContent('/entrar /produtos');
  });

  it('cliente adiciona e o carrinho é salvo só na conta (PUT /carrinho)', async () => {
    estado.user = { id: 9, tipo: 'cliente' };
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/carrinho') return { itens: [], total_itens: 0, atualizado_em: null };
      return { produtos: [], paginacao: { total: 0, pagina: 1, limite: 100, total_paginas: 1 } };
    });
    abrir();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/carrinho'));
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }));
    expect(screen.getByTestId('itens')).toHaveTextContent('1 itens');
    await vi.waitFor(() => expect(api.put).toHaveBeenCalledWith('/carrinho', { itens: [{ id_produto: 3, quantidade: 6 }] }), { timeout: 2000 });
    expect(localStorage.getItem('mantiqueira.carrinho')).toBeNull();
  });
});
