import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./ManagerLayout', () => ({ useManager: () => ({ refreshCounters: vi.fn() }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => vi.fn() }));

import Customers from './Customers';

const CLIENTE = {
  id_usuario: 7, nome: 'Ana', nome_exibicao: 'Mercadinho LTDA', razao_social: 'Mercadinho LTDA', cnpj: '11.222.333/0001-81', cnpj_original: null,
  email: 'contato@mercadinho.test', telefone: '11999999999', ativo: true, criado_em: '2026-11-30T12:00:00.000Z', cidade: 'Campinas', total_pedidos: 4,
};
const INATIVO = { ...CLIENTE, id_usuario: 8, nome_exibicao: 'Bazar Fechado', razao_social: null, ativo: false };
const CONTAGENS = { total: 5, novos_7_dias: 1, sem_cnpj: 0, com_pedido_senha: 2, inativos: 1 };
const PEDIDO_SENHA = {
  id_pedido: 1, status: 'pendente', criado_em: '2026-12-01T10:00:00.000Z',
  cliente: { id_usuario: 9, nome_exibicao: 'Padaria Sol', cnpj: '22.333.444/0001-55', telefone: '11988887777', ativo: true },
};

let contagensResposta: unknown = null;
let chamadas: URL[] = [];
let metodos: { metodo: string; caminho: string; corpo: unknown }[] = [];
beforeEach(() => {
  chamadas = [];
  metodos = [];
  contagensResposta = CONTAGENS;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://localhost');
    chamadas.push(u);
    metodos.push({ metodo: init?.method ?? 'GET', caminho: u.pathname, corpo: init?.body ? JSON.parse(String(init.body)) : null });
    const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200 });
    if (init?.method && init.method !== 'GET') return json({});
    if (u.pathname.endsWith('/clientes/contagens')) return contagensResposta === 500 ? new Response('{}', { status: 500 }) : json(contagensResposta);
    // O servidor filtra por ativo: ativo=false devolve só os inativos; ativo=true, só os ativos.
    if (u.pathname.endsWith('/clientes') && u.searchParams.get('ativo') === 'false') {
      return json({ clientes: [INATIVO], paginacao: { total: 1, pagina: 1, limite: Number(u.searchParams.get('limite')), total_paginas: 1 } });
    }
    if (u.pathname.endsWith('/clientes') && u.searchParams.get('ativo') === 'true') {
      return json({ clientes: [CLIENTE], paginacao: { total: 4, pagina: 1, limite: Number(u.searchParams.get('limite')), total_paginas: 1 } });
    }
    if (u.pathname.endsWith('/redefinicoes-senha/pedidos')) return json({ pedidos: [PEDIDO_SENHA], paginacao: { total: 1, pagina: 1, limite: 100, total_paginas: 1 } });
    if (u.pathname.endsWith('/clientes')) {
      const total = u.searchParams.get('novos_dias') ? 1 : u.searchParams.get('sem_cnpj') ? 0 : 5;
      return json({ clientes: [CLIENTE], paginacao: { total, pagina: 1, limite: Number(u.searchParams.get('limite')), total_paginas: 1 } });
    }
    return json({});
  }));
});
afterEach(() => vi.unstubAllGlobals());

function MostraUrl() {
  return <span data-testid="url">{useLocation().search}</span>;
}
const abrir = (url = '/gestor/clientes') => render(<MemoryRouter initialEntries={[url]}><Customers /><MostraUrl /></MemoryRouter>);
// Listagem da tabela (limite 10).
const listagens = () => chamadas.filter((u) => u.pathname.endsWith('/clientes') && u.searchParams.get('limite') === '10');
const ultimaListagem = () => listagens()[listagens().length - 1].searchParams;

describe('Clientes: barra de filtros', () => {
  it('chips de escolha única com as contagens de GET /clientes/contagens (inclui Inativos)', async () => {
    abrir();
    expect(await screen.findByText('Mercadinho LTDA')).toBeInTheDocument();
    const grupo = screen.getByRole('radiogroup', { name: 'Atenção' });
    await vi.waitFor(() => expect(within(grupo).getAllByRole('radio').map((r) => r.textContent))
      .toEqual(['Todos5', 'Novos (7 dias)1', 'Sem CNPJ validado0', 'Com pedido de senha2', 'Inativos1']));
    expect(within(grupo).getByRole('radio', { name: /^Todos/ })).toHaveAttribute('aria-checked', 'true');
    // Uma chamada só para os números (não mais uma listagem com limite=1 por chip).
    expect(chamadas.some((u) => u.pathname.endsWith('/clientes') && u.searchParams.get('limite') === '1')).toBe(false);
  });

  it('contagens respeitam a busca', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    await userEvent.type(screen.getByRole('searchbox'), 'merc');
    await vi.waitFor(() => expect(chamadas.some((u) => u.pathname.endsWith('/clientes/contagens') && u.searchParams.get('busca') === 'merc')).toBe(true));
  });

  it('cartão de alerta só com pedidos: "2 clientes pediram nova senha" e "Ver pedidos" liga o chip', async () => {
    abrir();
    const cartao = (await screen.findByText('2 clientes pediram nova senha')).closest('[role="status"]') as HTMLElement;
    await userEvent.click(within(cartao).getByRole('button', { name: 'Ver pedidos' }));
    expect(screen.getByRole('radio', { name: /^Com pedido de senha/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('2 clientes pediram nova senha')).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Pedidos de nova senha' })).toBeInTheDocument();
  });

  it('sem pedidos de senha, não há cartão de alerta', async () => {
    CONTAGENS.com_pedido_senha = 0;
    try {
      abrir();
      await screen.findByText('Mercadinho LTDA');
      await vi.waitFor(() => expect(screen.getByRole('radio', { name: /^Com pedido de senha/ })).toHaveTextContent('0'));
      expect(screen.queryByText(/pediram nova senha|pediu nova senha/)).not.toBeInTheDocument();
    } finally {
      CONTAGENS.com_pedido_senha = 2;
    }
  });

  it('"Inativos" filtra no servidor: GET /clientes?ativo=false paginado (sem buscar todas as páginas) e grava ?ativo=false', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    chamadas = [];
    await userEvent.click(screen.getByRole('radio', { name: /^Inativos/ }));
    expect(await screen.findByText('Bazar Fechado')).toBeInTheDocument();
    expect(screen.queryByText('Mercadinho LTDA')).not.toBeInTheDocument();
    const pedidos = chamadas.filter((u) => u.pathname.endsWith('/clientes'));
    expect(pedidos.length).toBeGreaterThan(0);
    for (const u of pedidos) {
      expect(u.searchParams.get('ativo')).toBe('false');
      expect(u.searchParams.get('limite')).toBe('10');
    }
    expect(screen.getByTestId('url').textContent).toBe('?ativo=false');
  });

  it('o front não filtra no navegador: o que o servidor devolver no chip "Inativos" aparece', async () => {
    vi.mocked(fetch).mockImplementation(async (url) => {
      const u = new URL(String(url), 'http://localhost');
      chamadas.push(u);
      if (u.pathname.endsWith('/clientes/contagens')) return new Response(JSON.stringify(CONTAGENS));
      if (u.pathname.endsWith('/clientes')) return new Response(JSON.stringify({ clientes: [CLIENTE, INATIVO], paginacao: { total: 2, pagina: 1, limite: 10, total_paginas: 1 } }));
      return new Response('{}');
    });
    abrir('/gestor/clientes?ativo=false');
    expect(await screen.findByText('Bazar Fechado')).toBeInTheDocument();
    expect(screen.getByText('Mercadinho LTDA')).toBeInTheDocument();
  });

  it('link antigo ?inativos=true ainda abre o chip e vira ?ativo=false', async () => {
    abrir('/gestor/clientes?inativos=true');
    expect(await screen.findByText('Bazar Fechado')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Inativos/ })).toHaveAttribute('aria-checked', 'true');
    await vi.waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?ativo=false'));
  });

  it('?ativo=true (cartão "Clientes ativos" do Painel): pede ativo=true e mostra a etiqueta removível "Só ativos"', async () => {
    abrir('/gestor/clientes?ativo=true');
    expect(await screen.findByText('Mercadinho LTDA')).toBeInTheDocument();
    await vi.waitFor(() => expect(listagens().slice(-1)[0]?.searchParams.get('ativo')).toBe('true'));
    const remover = screen.getByRole('button', { name: /Só ativos/ });
    chamadas = [];
    await userEvent.click(remover);
    await vi.waitFor(() => expect(listagens().length).toBeGreaterThan(0));
    expect(listagens().every((u) => !u.searchParams.has('ativo'))).toBe(true);
    expect(screen.getByTestId('url').textContent).toBe('');
  });

  it('escolher "Inativos" desliga "Só ativos" (nunca pede os dois)', async () => {
    abrir('/gestor/clientes?ativo=true');
    await screen.findByText('Mercadinho LTDA');
    await userEvent.click(screen.getByRole('radio', { name: /^Inativos/ }));
    expect(await screen.findByText('Bazar Fechado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Só ativos/ })).not.toBeInTheDocument();
    expect(listagens().slice(-1)[0]?.searchParams.get('ativo')).toBe('false');
  });

  it('contagens fora do formato: chips sem número, aviso com "Tentar de novo" e a lista continua', async () => {
    contagensResposta = { mensagem: 'ok' };
    abrir();
    expect(await screen.findByText('Mercadinho LTDA')).toBeInTheDocument();
    expect(await screen.findByText('Não deu para carregar os números.')).toBeInTheDocument();
    const grupo = screen.getByRole('radiogroup', { name: 'Atenção' });
    expect(within(grupo).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Todos', 'Novos (7 dias)', 'Sem CNPJ validado', 'Com pedido de senha', 'Inativos']);
    expect(screen.queryByText(/pediu nova senha|pediram nova senha/)).not.toBeInTheDocument();
    contagensResposta = CONTAGENS;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await vi.waitFor(() => expect(within(grupo).getByRole('radio', { name: /^Todos/ }).textContent).toBe('Todos5'));
    expect(screen.queryByText('Não deu para carregar os números.')).not.toBeInTheDocument();
  });

  it('contagens com erro do servidor também não quebram a tela', async () => {
    contagensResposta = 500;
    abrir();
    expect(await screen.findByText('Mercadinho LTDA')).toBeInTheDocument();
    expect(await screen.findByText('Não deu para carregar os números.')).toBeInTheDocument();
  });

  it('ações da linha no menu "⋯"; bloquear deixa a linha na lista, esmaecida e com "Inativo"', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    await userEvent.click(screen.getByRole('button', { name: 'Ações de Mercadinho LTDA' }));
    const menu = screen.getByRole('menu', { name: 'Ações de Mercadinho LTDA' });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Ver detalhes e editar', 'Redefinir senha', 'Bloquear acesso']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Bloquear acesso' }));
    await vi.waitFor(() => expect(metodos.find((m) => m.metodo === 'PUT')).toMatchObject({ caminho: '/api/v1/clientes/7', corpo: { ativo: false } }));
    const linha = screen.getByText('Mercadinho LTDA').closest('tr')!;
    expect(linha).toHaveClass('opacity-60');
    expect(within(linha).getByText('Inativo')).toBeInTheDocument();
    expect(within(linha).getByRole('switch', { name: 'Ativar Mercadinho LTDA' })).toHaveAttribute('aria-checked', 'false');
  });

  it('"Novos (7 dias)" pede novos_dias=7 ordenado pelos mais recentes e grava ?novos=7 na URL', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    await userEvent.click(screen.getByRole('radio', { name: /^Novos/ }));
    await vi.waitFor(() => expect(ultimaListagem().get('novos_dias')).toBe('7'));
    expect(ultimaListagem().get('ordenar')).toBe('recentes');
    expect(screen.getByTestId('url').textContent).toBe('?novos=7');
  });

  it('?novos=7 (aviso do sino) já abre com o chip ligado', async () => {
    abrir('/gestor/clientes?novos=7');
    expect(await screen.findByRole('radio', { name: /^Novos/ })).toHaveAttribute('aria-checked', 'true');
    await vi.waitFor(() => expect(ultimaListagem().get('novos_dias')).toBe('7'));
  });

  it('"Sem CNPJ validado" pede sem_cnpj=true; uma opção por vez', async () => {
    abrir('/gestor/clientes?novos=7');
    await screen.findByText('Mercadinho LTDA');
    await userEvent.click(screen.getByRole('radio', { name: /^Sem CNPJ/ }));
    await vi.waitFor(() => expect(ultimaListagem().get('sem_cnpj')).toBe('true'));
    expect(ultimaListagem().get('novos_dias')).toBeNull();
    expect(screen.getByRole('radio', { name: /^Novos/ })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('url').textContent).toBe('?sem_cnpj=true');
  });

  it('"Com pedido de senha" mostra a lista de pedidos pendentes no lugar da tabela', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    await userEvent.click(screen.getByRole('radio', { name: /^Com pedido de senha/ }));
    const secao = await screen.findByRole('region', { name: 'Pedidos de nova senha' });
    expect(within(secao).getByText('Padaria Sol')).toBeInTheDocument();
    expect(screen.queryByText('Mercadinho LTDA')).not.toBeInTheDocument();
    expect(screen.getByTestId('url').textContent).toBe('?senha=pendente');
  });

  it('ordenação, busca como etiqueta removível e "Limpar filtros"', async () => {
    abrir();
    await screen.findByText('Mercadinho LTDA');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ordenar' }), 'nome');
    await vi.waitFor(() => expect(ultimaListagem().get('ordenar')).toBe('nome'));
    await userEvent.type(screen.getByRole('searchbox'), 'merc');
    const etiquetas = await screen.findByRole('list', { name: 'Filtros ligados' });
    expect(within(etiquetas).getByRole('button', { name: 'Remover filtro Busca: “merc”' })).toBeInTheDocument();
    await vi.waitFor(() => expect(ultimaListagem().get('busca')).toBe('merc'));
    expect(screen.getByTestId('url').textContent).toBe('?ordenar=nome&busca=merc');
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await vi.waitFor(() => expect(screen.getByTestId('url').textContent).toBe(''));
    await vi.waitFor(() => expect(ultimaListagem().get('busca')).toBeNull());
  });

  it('"Exportar" (só o ícone) baixa os clientes do filtro atual', async () => {
    const criar = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() }));
    abrir('/gestor/clientes?sem_cnpj=true');
    await screen.findByText('Mercadinho LTDA');
    chamadas = [];
    const exportar = screen.getByRole('button', { name: 'Exportar clientes (CSV)' });
    expect(exportar).toHaveTextContent('');
    await userEvent.click(exportar);
    await vi.waitFor(() => expect(criar).toHaveBeenCalled());
    expect(chamadas.some((u) => u.pathname.endsWith('/clientes') && u.searchParams.get('sem_cnpj') === 'true')).toBe(true);
  });
});
