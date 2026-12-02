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
let avisos: unknown;
beforeEach(() => {
  avisos = { total: 0, avisos: [] };
  contagens = { por_status: { 'Aguardando Separação': 9, 'Em Separação': 1, 'Saiu para Entrega': 0, Entregue: 3, Cancelado: 0 }, total: 13, novos: 2, parados: 0 };
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/painel') return { pedidos_pendentes: 10, estoque_baixo: 3, clientes_ativos: 12 };
    if (path === '/painel/contadores') return { clientes_novos_7_dias: 1 };
    if (path === '/pedidos/contagens') return contagens;
    if (path === '/painel/alertas-reposicao') return { meta_reposicao: 50, alertas: [] };
    if (path === '/painel/avisos') return avisos;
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

describe('Painel: cartão "Avisos"', () => {
  it('mostra contas e contatos de exemplo com número, motivo e destino; selo com o número de avisos', async () => {
    avisos = {
      total: 2,
      avisos: [
        { tipo: 'contas_exemplo', quantidade: 2, titulo: 'Contas de exemplo', detalhe: 'Troque ou desative as contas criadas na instalação.', rota: '/gestor/equipe' },
        { tipo: 'contatos_exemplo', quantidade: 1, titulo: 'Contatos de exemplo', detalhe: 'O e-mail do site ainda é o de exemplo.', rota: '/gestor/configuracoes' },
      ],
    };
    abrir();
    const cartao = (await screen.findByRole('heading', { name: 'Avisos' })).closest('div.rounded-card') as HTMLElement;
    const conta = await within(cartao).findByRole('link', { name: /2 contas de exemplo na equipe/ });
    expect(conta).toHaveAttribute('href', '/gestor/equipe');
    expect(within(conta).getByText('Troque ou desative as contas criadas na instalação.')).toBeInTheDocument();
    const contato = within(cartao).getByRole('link', { name: /1 contato de exemplo nas configurações/ });
    expect(contato).toHaveAttribute('href', '/gestor/configuracoes');
    expect(within(cartao).getByRole('img', { name: '2 avisos' })).toHaveTextContent('2');
  });

  it('tipo desconhecido não quebra: mostra o texto do back e leva ao Painel; itens inválidos são ignorados', async () => {
    avisos = {
      total: 3,
      avisos: [
        { tipo: 'algo_novo_do_back', quantidade: 4, titulo: 'Algo novo para olhar', detalhe: 'Detalhe que só o back conhece.', rota: '/gestor/tela-que-nao-existe' },
        null,
        { quantidade: 2, titulo: 'Sem tipo' },
        { tipo: 'contas_exemplo', quantidade: 0, titulo: 'Contas de exemplo', detalhe: 'Resolvido', rota: '/gestor/equipe' },
      ],
    };
    abrir();
    const link = await screen.findByRole('link', { name: /Algo novo para olhar/ });
    expect(link).toHaveAttribute('href', '/gestor');
    expect(within(link).getByText('Detalhe que só o back conhece.')).toBeInTheDocument();
    expect(screen.queryByText('Sem tipo')).not.toBeInTheDocument();
    expect(screen.queryByText(/contas? de exemplo/)).not.toBeInTheDocument(); // quantidade 0 = resolvido
    // A tela continua: os cartões de cima seguem com os números.
    expect(await within(screen.getByRole('link', { name: 'Clientes ativos: ver detalhes' })).findByText('12')).toBeInTheDocument();
  });

  it('resposta fora do formato (sem lista) mostra "Tudo em dia" em vez de quebrar', async () => {
    avisos = { mensagem: 'ok' };
    abrir();
    expect(await screen.findByText('Nenhum aviso agora. Tudo em dia.')).toBeInTheDocument();
  });
});
