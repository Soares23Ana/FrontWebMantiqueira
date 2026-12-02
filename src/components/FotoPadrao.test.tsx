import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../context/CartContext', () => ({ useCart: () => ({ add: vi.fn(), items: [], favIds: [], toggleFavorite: vi.fn() }), toMultiple: (q: number) => q }));
vi.mock('../context/StoreContext', () => ({ useStore: () => ({ selos: new Map() }) }));
vi.mock('../context/ThemeContext', () => ({ useTheme: () => ({ escuro: false }), corNoTema: (c: string) => c }));
vi.mock('../utils/events', () => ({ track: vi.fn() }));
vi.mock('./Reveal', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import { fotoProduto, imageUrl, SEM_FOTO } from '../api/client';
import ProductDetail from '../pages/ProductDetail';
import ProductCard from './ProductCard';

const base = {
  id_produto: 1, sku: 'S1', nome: 'Fralda G', descricao: null, destaques: null, categoria: null, marca: null,
  multiplo_venda: 1, disponibilidade: 'disponivel' as const,
};

afterEach(() => vi.unstubAllGlobals());

describe('Foto padrão para produtos sem foto', () => {
  it('imageUrl e fotoProduto usam /img/sem-foto.svg sem imagem ou com sem_foto: true', () => {
    expect(SEM_FOTO).toBe('/img/sem-foto.svg');
    expect(imageUrl(null)).toBe('/img/sem-foto.svg');
    expect(imageUrl('')).toBe('/img/sem-foto.svg');
    expect(fotoProduto({ imagem_url: null })).toBe('/img/sem-foto.svg');
    expect(fotoProduto({ imagem_url: '/img/antiga.webp', sem_foto: true })).toBe('/img/sem-foto.svg');
    expect(fotoProduto({ imagem_url: '/img/fralda.webp', sem_foto: false })).toBe('/img/fralda.webp');
  });

  it('cartão do produto: mostra a foto padrão quando sem_foto é true e a foto real quando não', () => {
    const { unmount } = render(<MemoryRouter><ProductCard product={{ ...base, imagem_url: null, sem_foto: true }} /></MemoryRouter>);
    expect(screen.getByRole('img', { name: 'Fralda G' })).toHaveAttribute('src', '/img/sem-foto.svg');
    unmount();
    render(<MemoryRouter><ProductCard product={{ ...base, imagem_url: '/img/fralda.webp', sem_foto: false }} /></MemoryRouter>);
    expect(screen.getByRole('img', { name: 'Fralda G' })).toHaveAttribute('src', '/img/fralda.webp');
  });

  it('detalhe do produto: usa a foto padrão quando a API manda sem_foto', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url, 'http://localhost');
      const corpo = u.pathname.endsWith('/produtos/1')
        ? { produto: { ...base, imagem_url: null, sem_foto: true } }
        : { produtos: [], paginacao: { total: 0, pagina: 1, limite: 4, total_paginas: 1 } };
      return new Response(JSON.stringify(corpo), { status: 200 });
    }));
    render(
      <MemoryRouter initialEntries={['/produto/1']}>
        <Routes><Route path="/produto/:id" element={<ProductDetail />} /></Routes>
      </MemoryRouter>,
    );
    const fotos = await screen.findAllByRole('img', { name: 'Fralda G' });
    expect(fotos.length).toBeGreaterThan(0);
    expect(fotos.every((f) => f.getAttribute('src') === '/img/sem-foto.svg')).toBe(true);
  });
});
