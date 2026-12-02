import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { estado } = vi.hoisted(() => ({
  estado: {
    user: null as null | { id: number; nome: string; tipo: 'cliente' | 'equipe' },
    items: [] as { id_produto: number; quantidade: number; nome: string; imagem_url: null; multiplo_venda: number }[],
  },
}));

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: estado.user }) }));
vi.mock('../context/CartContext', () => ({ useCart: () => ({ items: estado.items, count: 0, favIds: [], add: vi.fn(), toggleFavorite: vi.fn() }) }));
vi.mock('../context/StoreContext', () => ({ useStore: () => ({ categorias: [], campanhas: [], marcas: [], selos: new Map(), config: { whatsapp: '5519900000000' } }) }));
vi.mock('../components/Logo', () => ({ default: () => null }));
vi.mock('../components/ThemeToggle', () => ({ default: () => null }));
vi.mock('../components/SearchAutocomplete', () => ({ default: () => null }));
vi.mock('../components/Hero', () => ({ default: () => null }));
vi.mock('../components/BrandPanels', () => ({ default: () => null }));
vi.mock('../components/ZoomBanner', () => ({ default: () => null }));
vi.mock('../components/PopupCms', () => ({ default: () => null }));
vi.mock('../utils/events', () => ({ track: vi.fn() }));
// Reveal usa IntersectionObserver (não existe no jsdom): aqui só mostra o conteúdo.
vi.mock('../components/Reveal', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import { api } from '../api/client';
import Header from '../components/Header';
import MobileCartBar from '../components/MobileCartBar';
import WhatsAppButton from '../components/WhatsAppButton';
import { NotificationsProvider } from '../context/NotificationsContext';
import Catalog from './Catalog';
import Home from './Home';

const produto = (id: number, nome: string) => ({
  id_produto: id, sku: `S${id}`, nome, descricao: null, destaques: null, imagem_url: null, categoria: null, marca: null,
  multiplo_venda: 1, disponibilidade: 'disponivel',
});
const pag = (n: number) => ({ total: n, pagina: 1, limite: 24, total_paginas: 1 });

function Endereco() {
  const l = useLocation();
  return <span data-testid="url">{l.pathname + l.search}</span>;
}

beforeEach(() => {
  estado.user = null;
  estado.items = [];
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string, q?: Record<string, unknown>) => {
    if (path === '/produtos/filtros') return { categorias: [], marcas: [], disponibilidade: { disponivel: 1, ultimas_unidades: 0, indisponivel: 0, em_estoque: 1 } };
    if (path === '/produtos' && q?.ja_comprei) return { produtos: [produto(9, 'Comprado antes')], paginacao: pag(1) };
    if (path === '/produtos') return { produtos: [produto(1, 'Sabonete')], paginacao: pag(1) };
    if (path === '/cms') return { banners: [] };
    if (path === '/minha-conta/notificacoes/contador') return { nao_lidas: 3 };
    return {};
  });
});

const abrirCatalogo = (url = '/produtos') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/produtos" element={<><Catalog /><Endereco /></>} /></Routes>
  </MemoryRouter>,
);

describe('Catálogo: "Já comprei" e "Mais pedidos"', () => {
  it('visitante vê "Mais pedidos", mas não "Já comprei" nem "Meus mais pedidos"', async () => {
    abrirCatalogo();
    await screen.findByText('Sabonete');
    const ordenar = screen.getByLabelText(/Ordenar por/);
    expect(within(ordenar).getByRole('option', { name: 'Mais pedidos' })).toHaveValue('mais_pedidos');
    expect(within(ordenar).queryByRole('option', { name: 'Meus mais pedidos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Já comprei' })).not.toBeInTheDocument();
  });

  it('visitante com ?ja_comprei=true no endereço: o filtro é ignorado', async () => {
    abrirCatalogo('/produtos?ja_comprei=true&ordenar=meus_mais_pedidos');
    await screen.findByText('Sabonete');
    expect(api.get).toHaveBeenCalledWith('/produtos', expect.objectContaining({ ja_comprei: '', ordenar: '' }));
  });

  it('cliente: chip "Já comprei" vai para a URL e pede ja_comprei=true; "Meus mais pedidos" vira ordenar=meus_mais_pedidos', async () => {
    estado.user = { id: 1, nome: 'Loja', tipo: 'cliente' };
    abrirCatalogo();
    await screen.findByText('Sabonete');
    await userEvent.click(screen.getByRole('button', { name: 'Já comprei' }));
    expect(screen.getByTestId('url')).toHaveTextContent('ja_comprei=true');
    expect(await screen.findByText('Comprado antes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Já comprei' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.selectOptions(screen.getByLabelText(/Ordenar por/), 'meus_mais_pedidos');
    expect(screen.getByTestId('url')).toHaveTextContent('ordenar=meus_mais_pedidos');
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/produtos', expect.objectContaining({ ja_comprei: 'true', ordenar: 'meus_mais_pedidos' })));
  });
});

describe('Home: faixa "Seus mais pedidos"', () => {
  const abrirHome = () => render(<MemoryRouter><Home /></MemoryRouter>);

  it('cliente com histórico vê a faixa com "Ver todos"', async () => {
    estado.user = { id: 1, nome: 'Loja', tipo: 'cliente' };
    abrirHome();
    expect(await screen.findByRole('heading', { name: 'Seus mais pedidos' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/produtos', { ordenar: 'meus_mais_pedidos', ja_comprei: true, limite: 8 });
    expect(screen.getByRole('link', { name: 'Ver todos' })).toHaveAttribute('href', '/produtos?ja_comprei=true&ordenar=meus_mais_pedidos');
  });

  it('sem itens, a faixa não aparece; visitante nem consulta', async () => {
    abrirHome();
    await screen.findByText('Sabonete');
    expect(screen.queryByRole('heading', { name: 'Seus mais pedidos' })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith('/produtos', expect.objectContaining({ ordenar: 'meus_mais_pedidos' }));
  });

  it('os textos sem promessa: nada de frete grátis, valor mínimo ou número de itens', async () => {
    abrirHome();
    await screen.findByText('Sabonete');
    const texto = document.body.textContent ?? '';
    expect(texto).not.toMatch(/frete|R\$|2\.000/i);
    expect(screen.getByText('Pedido online 24 horas')).toBeInTheDocument();
  });
});

describe('Barra "Ver carrinho" (celular) e sino do cliente', () => {
  const abrirLoja = (url = '/produtos') => render(
    <MemoryRouter initialEntries={[url]}>
      <NotificationsProvider>
        <Header />
        <MobileCartBar />
        <WhatsAppButton />
      </NotificationsProvider>
    </MemoryRouter>,
  );

  it('cliente com itens vê "Ver carrinho (N itens)" e o WhatsApp sobe para não ficar em cima', () => {
    estado.user = { id: 1, nome: 'Loja', tipo: 'cliente' };
    estado.items = [
      { id_produto: 1, quantidade: 12, nome: 'A', imagem_url: null, multiplo_venda: 12 },
      { id_produto: 2, quantidade: 1, nome: 'B', imagem_url: null, multiplo_venda: 1 },
    ];
    abrirLoja();
    expect(screen.getByRole('link', { name: 'Ver carrinho (2 itens)' })).toHaveAttribute('href', '/carrinho');
    expect(screen.getByRole('link', { name: 'Falar no WhatsApp' }).className).toContain('bottom-24');
  });

  it('sem itens, visitante ou já no carrinho: sem barra', () => {
    estado.user = { id: 1, nome: 'Loja', tipo: 'cliente' };
    abrirLoja();
    expect(screen.queryByRole('link', { name: /Ver carrinho/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Falar no WhatsApp' }).className).not.toContain('bottom-24');
  });

  it('o cabeçalho do cliente tem o sino com o número de não lidas', async () => {
    estado.user = { id: 1, nome: 'Loja', tipo: 'cliente' };
    abrirLoja();
    const sino = await screen.findByRole('link', { name: 'Notificações (3 não lidas)' });
    expect(sino).toHaveAttribute('href', '/minha-conta/notificacoes');
    expect(within(sino).getByText('3')).toBeInTheDocument();
  });

  it('visitante não tem sino', () => {
    abrirLoja();
    expect(screen.queryByRole('link', { name: /Notificações/ })).not.toBeInTheDocument();
  });
});
