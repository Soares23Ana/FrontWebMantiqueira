import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn() } };
});

import { api } from '../../api/client';
import Overview from './Overview';

let contagens: unknown;
beforeEach(() => {
  contagens = { por_status: { 'Aguardando Separação': 9, 'Em Separação': 1, 'Saiu para Entrega': 0, Entregue: 3, Cancelado: 0 }, total: 13, novos: 2, parados: 0 };
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/painel') return { pedidos_pendentes: 10, estoque_baixo: 3, clientes_ativos: 12 };
    if (path === '/painel/contadores') return { clientes_novos_7_dias: 1 };
    if (path === '/pedidos/contagens') return contagens;
    if (path === '/painel/alertas-reposicao') return { meta_reposicao: 50, alertas: [] };
    if (path === '/painel/avisos') return { total: 0, avisos: [] };
    return { pedidos: [], paginacao: { total: 0, pagina: 1, limite: 6, total_paginas: 0 } };
  });
});
const abrir = () => render(<MemoryRouter><Overview /></MemoryRouter>);

describe('Painel: cartões que abrem a lista que contam', () => {
  it('"Clientes ativos" abre Clientes com ativo=true; "Aguardando separação" usa /pedidos/contagens', async () => {
    abrir();
    const ativos = await screen.findByRole('link', { name: 'Clientes ativos: ver detalhes' });
    expect(ativos).toHaveAttribute('href', '/gestor/clientes?ativo=true');
    expect(await within(ativos).findByText('12')).toBeInTheDocument();
    const aguardando = screen.getByRole('link', { name: 'Aguardando separação: ver detalhes' });
    expect(await within(aguardando).findByText('9')).toBeInTheDocument();
    expect(aguardando).toHaveAttribute('href', '/gestor/pedidos?status=Aguardando%20Separa%C3%A7%C3%A3o');
  });

  it('contagens fora do formato: o cartão mostra "—" e o resto do painel continua', async () => {
    contagens = { pedidos: [] };
    abrir();
    const aguardando = await screen.findByRole('link', { name: 'Aguardando separação: ver detalhes' });
    expect(await within(aguardando).findByText('—')).toBeInTheDocument();
    expect(await within(screen.getByRole('link', { name: 'Clientes ativos: ver detalhes' })).findByText('12')).toBeInTheDocument();
  });
});
