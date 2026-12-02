import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return {
    ...real,
    api: {
      get: vi.fn(async (path: string) => (path === '/produtos'
        ? { produtos: [], paginacao: { total: 40, pagina: 1, limite: 8, total_paginas: 5 } }
        : path === '/cms' ? { banners: [] } : {})),
    },
  };
});
vi.mock('../context/StoreContext', () => ({
  useStore: () => ({ config: null, marcas: [], campanhas: [], selos: new Map(),
    categorias: [{ id_categoria: 1, nome: 'Farmácia', slug: 'farmacia' }, { id_categoria: 2, nome: 'Bem-estar e saúde', slug: 'bem-estar' }] }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
// As seções de vitrine não importam aqui.
vi.mock('../components/Hero', () => ({ default: () => null }));
vi.mock('../components/ZoomBanner', () => ({ default: () => null }));
vi.mock('../components/BrandPanels', () => ({ default: () => null }));
vi.mock('../components/Benefits', () => ({ default: () => null }));
vi.mock('../components/PopupCms', () => ({ default: () => null }));

import Home from './Home';

describe('Home: Destaques sem filtro duplicado', () => {
  it('só o título "Destaques" (sem subtítulo nem fileira de categorias) e o botão "Ver todos os N produtos"', async () => {
    render(<MemoryRouter><Home /></MemoryRouter>);
    const secao = (await screen.findByRole('heading', { name: 'Destaques' })).closest('section')!;
    expect(within(secao).queryByText('Escolha uma categoria ou adicione ao carrinho.')).not.toBeInTheDocument();
    expect(within(secao).queryByRole('link', { name: 'Todos' })).not.toBeInTheDocument();
    expect(within(secao).queryByRole('link', { name: 'Farmácia' })).not.toBeInTheDocument();
    expect(await within(secao).findByRole('link', { name: 'Ver todos os 40 produtos' })).toHaveAttribute('href', '/produtos');
  });
});
