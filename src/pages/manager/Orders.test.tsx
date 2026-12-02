import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refreshCounters = vi.fn();
vi.mock('./ManagerLayout', () => ({ useManager: () => ({ refreshCounters }) }));
vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});

import { api, ApiError } from '../../api/client';
import Orders from './Orders';

function pedido(id: number, nome: string, extra: Record<string, unknown> = {}) {
  return {
    id_pedido: id, status: 'Aguardando Separação', data_pedido: '2026-11-17T12:00:00.000Z', data_entrega_desejada: null, data_entrega: null,
    observacao: null, motivo_cancelamento: null, endereco_entrega: null, itens: [], total_itens: 3, proximo_status: null,
    cliente: { nome_exibicao: nome, cnpj: '00.000.000/0001-00', nome, email: 'a@b.c', telefone: null }, ...extra,
  };
}
const pag = { total: 3, pagina: 1, limite: 10, total_paginas: 1 };

beforeEach(() => {
  refreshCounters.mockReset();
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/pedidos/1') return { pedido: pedido(1, 'Mercado Novo', { visto: true }) };
    if (path === '/configuracoes') return { configuracoes: [{ chave: 'horas_pedido_parado', valor: 48, publica: false, descricao: '', atualizado_em: null }] };
    return { pedidos: [pedido(1, 'Mercado Novo', { visto: false }), pedido(2, 'Padaria Vista', { visto: true }), pedido(3, 'Loja Antiga')], paginacao: pag };
  });
});

const linha = async (nome: string) => (await screen.findByText(nome)).closest('tr') as HTMLElement;
// A listagem da tabela (limite da página).
const listouCom = (q: Record<string, unknown>) => vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/pedidos', expect.objectContaining({ ...q, limite: 10 })));
function MostraUrl() {
  return <span data-testid="url">{useLocation().search}</span>;
}
const abrir = () => render(<MemoryRouter><Orders /></MemoryRouter>);

describe('Pedidos: etiqueta "Novo"', () => {
  it('aparece só em pedido com visto=false; visto e campo ausente ficam normais', async () => {
    abrir();
    expect(within(await linha('Mercado Novo')).getByText('Novo')).toBeInTheDocument();
    expect(within(await linha('Padaria Vista')).queryByText('Novo')).not.toBeInTheDocument();
    expect(within(await linha('Loja Antiga')).queryByText('Novo')).not.toBeInTheDocument();
    expect(screen.getAllByText('Novo')).toHaveLength(1);
  });

  it('carregar a lista não marca nada nem atualiza o selo', async () => {
    abrir();
    await linha('Mercado Novo');
    expect(refreshCounters).not.toHaveBeenCalled();
    expect(vi.mocked(api.get).mock.calls.every(([p]) => p === '/pedidos' || p === '/pedidos/contagens' || p === '/configuracoes')).toBe(true);
  });

  it('abrir o detalhe com sucesso atualiza o selo (refreshCounters) e recarrega a lista', async () => {
    abrir();
    await userEvent.click(within(await linha('Mercado Novo')).getByRole('button', { name: 'Detalhes' }));
    await screen.findByRole('dialog', { name: 'Pedido #1' });
    await vi.waitFor(() => expect(refreshCounters).toHaveBeenCalledTimes(1));
    const listagens = vi.mocked(api.get).mock.calls.filter(([p]) => p === '/pedidos').length;
    expect(listagens).toBeGreaterThanOrEqual(2);
  });

  it('se o detalhe falhar, não atualiza o selo', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/pedidos/1') throw new Error('falhou');
      return { pedidos: [pedido(1, 'Mercado Novo', { visto: false })], paginacao: pag };
    });
    abrir();
    await userEvent.click(within(await linha('Mercado Novo')).getByRole('button', { name: 'Detalhes' }));
    await screen.findByRole('dialog', { name: 'Pedido #1' });
    expect(refreshCounters).not.toHaveBeenCalled();
  });
});

describe('Pedidos: parados, cliente avisado e aviso pelo WhatsApp', () => {
  const lista = (pedidos: unknown[]) => ({ pedidos, paginacao: { total: pedidos.length, pagina: 1, limite: 10, total_paginas: 1 } });
  const abrirEm = (url: string) => render(<MemoryRouter initialEntries={[url]}><Orders /></MemoryRouter>);

  beforeEach(() => {
    vi.mocked(api.patch).mockReset().mockResolvedValue({});
    vi.mocked(api.post).mockReset();
    vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  it('mostra as etiquetas "Parado", "Cliente avisado" e "Cliente ainda não avisado"', async () => {
    vi.mocked(api.get).mockImplementation(async () => lista([
      pedido(1, 'Mercado Novo', { parado: true, cliente_avisado: false }),
      pedido(2, 'Padaria Vista', { cliente_avisado: true }),
      pedido(3, 'Loja Antiga'),
    ]));
    abrir();
    expect(within(await linha('Mercado Novo')).getByText('Parado')).toBeInTheDocument();
    expect(within(await linha('Mercado Novo')).getByText('Cliente ainda não avisado')).toBeInTheDocument();
    expect(within(await linha('Padaria Vista')).getByText('Cliente avisado')).toBeInTheDocument();
    expect(within(await linha('Loja Antiga')).queryByText(/avisado|Parado/)).not.toBeInTheDocument();
  });

  it('avançar pela lista pede confirmação, salva e pergunta se quer avisar o cliente no WhatsApp', async () => {
    vi.mocked(api.get).mockImplementation(async () => lista([pedido(1, 'Mercado Novo', { proximo_status: 'Em Separação' })]));
    vi.mocked(api.post).mockResolvedValueOnce({ telefone_whatsapp: '5519999990000', mensagem: 'Olá!', link: 'https://wa.me/5519999990000?text=Ol%C3%A1!' });
    abrir();
    await userEvent.click(within(await linha('Mercado Novo')).getByRole('button', { name: 'Avançar o pedido #1 para “Em Separação”' }));
    expect(api.patch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar: marcar o pedido #1 como “Em Separação”' }));
    expect(api.patch).toHaveBeenCalledWith('/pedidos/1/status', { status: 'Em Separação' });
    expect(refreshCounters).toHaveBeenCalled();

    const dialogo = await screen.findByRole('dialog', { name: 'Andamento atualizado' });
    expect(within(dialogo).getByText('Avisar o cliente no WhatsApp?')).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Avisar no WhatsApp' }));
    expect(api.post).toHaveBeenCalledWith('/pedidos/1/avisar-cliente');
    expect(window.open).toHaveBeenCalledWith('https://wa.me/5519999990000?text=Ol%C3%A1!', '_blank', 'noopener,noreferrer');
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Andamento atualizado' })).not.toBeInTheDocument());
  });

  it('cliente sem telefone válido (422): mensagem clara e não abre o WhatsApp', async () => {
    vi.mocked(api.get).mockImplementation(async () => lista([pedido(1, 'Mercado Novo', { proximo_status: 'Em Separação' })]));
    vi.mocked(api.post).mockRejectedValueOnce(new ApiError(422, 'Telefone inválido.', 'VALIDACAO'));
    abrir();
    await userEvent.click(within(await linha('Mercado Novo')).getByRole('button', { name: /Avançar o pedido #1/ }));
    await userEvent.click(screen.getByRole('button', { name: /Confirmar: marcar o pedido #1/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Avisar no WhatsApp' }));
    expect(await screen.findByText(/não tem um telefone de WhatsApp válido/)).toBeInTheDocument();
    expect(window.open).not.toHaveBeenCalled();
  });

  it('no detalhe: "Imprimir pedido" abre a página de impressão e, depois de avançar, aparece o aviso do WhatsApp', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/pedidos/1') return { pedido: pedido(1, 'Mercado Novo', { visto: true, proximo_status: 'Em Separação', cliente_avisado: true }) };
      return lista([pedido(1, 'Mercado Novo')]);
    });
    abrir();
    await userEvent.click(within(await linha('Mercado Novo')).getByRole('button', { name: 'Detalhes' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Pedido #1' });
    expect(await within(dialogo).findByRole('link', { name: 'Imprimir pedido' })).toHaveAttribute('href', '/gestor/pedidos/1/imprimir');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Marcar como “Em Separação”' }));
    expect(api.patch).toHaveBeenCalledWith('/pedidos/1/status', { status: 'Em Separação' });
    expect(await within(dialogo).findByText('Avisar o cliente no WhatsApp?')).toBeInTheDocument();
  });

  it('o botão "Lista de separação" leva à página de impressão', async () => {
    abrir();
    expect(screen.getByRole('link', { name: 'Lista de separação' })).toHaveAttribute('href', '/gestor/pedidos/lista-separacao');
  });
});

describe('Pedidos: faixa de etapas, selos, período e etiquetas', () => {
  let contagens: Record<string, unknown>;
  beforeEach(() => {
    contagens = { por_status: { 'Aguardando Separação': 4, 'Em Separação': 2, 'Saiu para Entrega': 1, Entregue: 7, Cancelado: 1 }, total: 15, novos: 3, parados: 0 };
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/pedidos/contagens') return contagens;
      if (path === '/configuracoes') return { configuracoes: [{ chave: 'horas_pedido_parado', valor: 48, publica: false, descricao: '', atualizado_em: null }] };
      return { pedidos: [pedido(1, 'Mercado Novo', { visto: false })], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const abrirComUrl = (url = '/gestor/pedidos') => render(<MemoryRouter initialEntries={[url]}><Orders /><MostraUrl /></MemoryRouter>);
  const url = () => screen.getByTestId('url').textContent;
  const etapa = (nome: RegExp) => within(screen.getByRole('list', { name: 'Etapas do pedido' })).getByRole('button', { name: nome });
  const ultimaListagem = () => vi.mocked(api.get).mock.calls.filter(([p, q]) => p === '/pedidos' && (q as Record<string, unknown>)?.limite === 10).slice(-1)[0]?.[1] as Record<string, unknown>;
  const contouCom = (q: Record<string, unknown>) => vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/pedidos/contagens', expect.objectContaining(q)));
  const etiquetas = () => within(screen.getByRole('list', { name: 'Filtros ligados' })).getAllByRole('button').map((b) => b.textContent);

  it('a faixa mostra as etapas na ordem do fluxo com as contagens de GET /pedidos/contagens, e o cartão "Cancelados" no fim', async () => {
    abrirComUrl();
    const faixa = screen.getByRole('list', { name: 'Etapas do pedido' });
    await vi.waitFor(() => expect(within(faixa).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Aguardando Separação: 4 pedidos', 'Em Separação: 2 pedidos', 'Saiu para Entrega: 1 pedido', 'Entregue: 7 pedidos', 'Cancelados: 1 pedido',
    ]));
    expect(within(faixa).getByRole('button', { name: 'Cancelados: 1 pedido' })).toHaveTextContent('Cancelados1');
    // Sem bolinhas coloridas por etapa: só "Aguardando Separação" (com pedidos) tem o ponto de destaque.
    const pontos = within(faixa).getAllByRole('button').map((b) => b.querySelectorAll('.rounded-full').length);
    expect(pontos).toEqual([1, 0, 0, 0, 0]);
    await contouCom({ de: '', ate: '', busca: '' });
    // A faixa e os selos não usam mais a listagem com limite=1.
    expect(vi.mocked(api.get).mock.calls.some(([p, q]) => p === '/pedidos' && (q as Record<string, unknown>)?.limite === 1)).toBe(false);
  });

  it('contagens ausentes ou fora do formato: faixa com "—", selos escondidos, aviso com "Tentar de novo"; a lista continua', async () => {
    contagens = { mensagem: 'ok' };
    abrirComUrl();
    expect(await linha('Mercado Novo')).toBeTruthy();
    expect(await screen.findByText('Não deu para carregar os números.')).toBeInTheDocument();
    const faixa = screen.getByRole('list', { name: 'Etapas do pedido' });
    expect(within(faixa).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Aguardando Separação—', 'Em Separação—', 'Saiu para Entrega—', 'Entregue—', 'Cancelados—',
    ]);
    expect(screen.queryByRole('button', { name: /^\d+ novos?$/ })).not.toBeInTheDocument();
    // A faixa continua clicável (filtra a lista) mesmo sem números.
    await userEvent.click(etapa(/^Em Separação/));
    await listouCom({ status: 'Em Separação' });
    contagens = { por_status: { 'Aguardando Separação': 4 }, total: 4, novos: 3, parados: 0 };
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await vi.waitFor(() => expect(etapa(/^Aguardando Separação/)).toHaveAttribute('aria-label', 'Aguardando Separação: 4 pedidos'));
    // Etapa ausente na resposta conta 0.
    expect(etapa(/^Entregue/)).toHaveAttribute('aria-label', 'Entregue: 0 pedidos');
    expect(screen.queryByText('Não deu para carregar os números.')).not.toBeInTheDocument();
  });

  it('contagens com erro do servidor não quebram a tela', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/pedidos/contagens') throw new Error('falhou');
      if (path === '/configuracoes') return { configuracoes: [] };
      return { pedidos: [pedido(1, 'Mercado Novo')], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } };
    });
    abrirComUrl();
    expect(await linha('Mercado Novo')).toBeTruthy();
    expect(await screen.findByText('Não deu para carregar os números.')).toBeInTheDocument();
  });

  it('clicar numa etapa filtra a lista (status na URL e etiqueta); clicar de novo na ativa volta para "Todos"', async () => {
    abrirComUrl();
    await linha('Mercado Novo');
    await userEvent.click(etapa(/^Em Separação/));
    expect(etapa(/^Em Separação/)).toHaveAttribute('aria-pressed', 'true');
    await listouCom({ status: 'Em Separação' });
    await vi.waitFor(() => expect(url()).toBe('?status=Em+Separa%C3%A7%C3%A3o'));
    expect(etiquetas()).toEqual(['Etapa: Em Separação']);
    await userEvent.click(etapa(/^Em Separação/));
    expect(etapa(/^Em Separação/)).toHaveAttribute('aria-pressed', 'false');
    await vi.waitFor(() => expect(url()).toBe(''));
    expect(ultimaListagem().status).toBe('');
  });

  it('"Cancelados" também é uma etapa que liga e desliga', async () => {
    abrirComUrl();
    await linha('Mercado Novo');
    await userEvent.click(await screen.findByRole('button', { name: /^Cancelados/ }));
    await listouCom({ status: 'Cancelado' });
    expect(screen.getByRole('button', { name: /^Cancelados/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /^Cancelados/ }));
    await vi.waitFor(() => expect(ultimaListagem().status).toBe(''));
  });

  it('selos de alerta: "3 novos" aparece (N > 0) e liga "Só novos"; o de parados não aparece com 0', async () => {
    abrirComUrl();
    const novos = await screen.findByRole('button', { name: '3 novos' });
    expect(novos).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: /parado/ })).not.toBeInTheDocument();
    await userEvent.click(novos);
    expect(novos).toHaveAttribute('aria-pressed', 'true');
    await listouCom({ visto: false });
    await vi.waitFor(() => expect(url()).toBe('?novos=1'));
    await userEvent.click(novos);
    await vi.waitFor(() => expect(ultimaListagem().visto).toBeUndefined());
  });

  it('com parados > 0 o selo "N parados" aparece e liga o filtro parado=true', async () => {
    contagens = { ...contagens, novos: 0, parados: 2 };
    abrirComUrl();
    await userEvent.click(await screen.findByRole('button', { name: '2 parados' }));
    await listouCom({ parado: true });
    await vi.waitFor(() => expect(url()).toBe('?parado=true'));
    expect(screen.queryByRole('button', { name: /novo/ })).not.toBeInTheDocument();
  });

  it('?parado=true (aviso da central) liga o filtro; o selo fica visível para desligar mesmo com 0 e desligar não cria histórico', async () => {
    abrirComUrl('/gestor/pedidos?parado=true');
    await listouCom({ parado: true });
    const selo = await screen.findByRole('button', { name: '0 parados' });
    expect(selo).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(selo);
    await vi.waitFor(() => expect(url()).toBe(''));
    expect(ultimaListagem().parado).toBeUndefined();
  });

  it('"Período": os atalhos aplicam na hora (dias de Brasília), mudam as contagens e viram etiqueta', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T15:00:00Z'));
    abrirComUrl();
    await linha('Mercado Novo');
    await userEvent.click(screen.getByRole('button', { name: 'Período' }));
    const painel = await screen.findByRole('dialog', { name: 'Período' });
    expect(within(painel).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Hoje', '7 dias', '30 dias', 'Este mês', 'Personalizado']);
    expect(within(painel).queryByLabelText('De')).not.toBeInTheDocument();
    await userEvent.click(within(painel).getByRole('radio', { name: '7 dias' }));
    expect(screen.queryByRole('dialog', { name: 'Período' })).not.toBeInTheDocument();
    await listouCom({ de: '2026-11-26', ate: '2026-12-02' });
    await contouCom({ de: '2026-11-26', ate: '2026-12-02' });
    expect(screen.getByRole('button', { name: 'Período: 7 dias' })).toBeInTheDocument();
    await vi.waitFor(() => expect(url()).toBe('?periodo=7d'));
    expect(etiquetas()).toEqual(['Período: 7 dias']);

    await userEvent.click(screen.getByRole('button', { name: 'Período: 7 dias' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Período' })).getByRole('radio', { name: 'Este mês' }));
    await listouCom({ de: '2026-12-01', ate: '2026-12-02' });
    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Período: Este mês' }));
    await vi.waitFor(() => expect(ultimaListagem()).toMatchObject({ de: '', ate: '' }));
    expect(screen.getByRole('button', { name: 'Período' })).toBeInTheDocument();
  });

  it('"Personalizado" mostra De/Até, confere a ordem das datas e grava ?periodo=personalizado&de=&ate=', async () => {
    abrirComUrl();
    await linha('Mercado Novo');
    await userEvent.click(screen.getByRole('button', { name: 'Período' }));
    const painel = await screen.findByRole('dialog', { name: 'Período' });
    await userEvent.click(within(painel).getByRole('radio', { name: 'Personalizado' }));
    await userEvent.type(within(painel).getByLabelText('De'), '2026-11-10');
    await userEvent.type(within(painel).getByLabelText('Até'), '2026-11-05');
    await userEvent.click(within(painel).getByRole('button', { name: 'Aplicar' }));
    expect(within(painel).getByRole('alert')).toHaveTextContent('A data “De” precisa ser antes da data “Até”.');
    await userEvent.clear(within(painel).getByLabelText('Até'));
    await userEvent.type(within(painel).getByLabelText('Até'), '2026-11-20');
    await userEvent.click(within(painel).getByRole('button', { name: 'Aplicar' }));
    await listouCom({ de: '2026-11-10', ate: '2026-11-20' });
    await vi.waitFor(() => expect(url()).toBe('?periodo=personalizado&de=2026-11-10&ate=2026-11-20'));
    expect(etiquetas()).toEqual(['Período: 10/11/2026 a 20/11/2026']);
  });

  it('endereço antigo com ?de= (sem ?periodo) continua valendo como período personalizado', async () => {
    abrirComUrl('/gestor/pedidos?de=2026-11-01');
    await listouCom({ de: '2026-11-01', ate: '' });
    expect(await screen.findByRole('button', { name: 'Período: desde 01/11/2026' })).toBeInTheDocument();
  });

  it('a busca atualiza as contagens; etiquetas removíveis e "Limpar filtros" tiram tudo (URL inclusive)', async () => {
    abrirComUrl('/gestor/pedidos?status=Entregue&periodo=30d&busca=padaria');
    await listouCom({ status: 'Entregue', busca: 'padaria' });
    await contouCom({ busca: 'padaria' });
    await vi.waitFor(() => expect(etiquetas()).toEqual(['Etapa: Entregue', 'Período: 30 dias', 'Busca: “padaria”']));
    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Etapa: Entregue' }));
    await vi.waitFor(() => expect(ultimaListagem().status).toBe(''));
    await userEvent.type(screen.getByRole('searchbox'), ' central');
    await contouCom({ busca: 'padaria central' });
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await vi.waitFor(() => expect(url()).toBe(''));
    await vi.waitFor(() => expect(ultimaListagem()).toMatchObject({ status: '', de: '', ate: '', busca: '' }));
    expect(ultimaListagem().visto).toBeUndefined();
    expect(screen.queryByRole('list', { name: 'Filtros ligados' })).not.toBeInTheDocument();
  });

  it('o botão de ícone "Exportar" abre o menu e baixa os pedidos do filtro atual', async () => {
    abrirComUrl('/gestor/pedidos?novos=1');
    await linha('Mercado Novo');
    const baixar = vi.fn(async (_url: string) => new Response(JSON.stringify({ pedidos: [], paginacao: { total: 0, pagina: 1, limite: 100, total_paginas: 1 } }), { status: 200 }));
    vi.stubGlobal('fetch', baixar);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    await userEvent.click(within(screen.getByRole('menu', { name: 'Exportar' })).getByRole('menuitem', { name: 'Pedidos do filtro atual (CSV)' }));
    await vi.waitFor(() => expect(String(baixar.mock.calls[0]?.[0])).toContain('visto=false'));
  });
  it('etapa, "novos" e "parados" são exclusivos: escolher um desliga os outros', async () => {
    contagens = { ...contagens, parados: 2 };
    abrirComUrl();
    await linha('Mercado Novo');
    await userEvent.click(etapa(/^Em Separação/));
    await userEvent.click(await screen.findByRole('button', { name: '3 novos' }));
    await vi.waitFor(() => expect(ultimaListagem()).toMatchObject({ status: '', visto: false }));
    expect(etapa(/^Em Separação/)).toHaveAttribute('aria-pressed', 'false');
    expect(url()).toBe('?novos=1');
    await userEvent.click(screen.getByRole('button', { name: '2 parados' }));
    await vi.waitFor(() => expect(ultimaListagem()).toMatchObject({ parado: true }));
    expect(ultimaListagem().visto).toBeUndefined();
    expect(screen.getByRole('button', { name: '3 novos' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(etapa(/^Entregue/));
    await vi.waitFor(() => expect(ultimaListagem()).toMatchObject({ status: 'Entregue' }));
    expect(ultimaListagem().parado).toBeUndefined();
    expect(url()).toBe('?status=Entregue');
  });

  it('na URL com mais de uma visão, vale só uma (parado > novos > etapa)', async () => {
    abrirComUrl('/gestor/pedidos?status=Entregue&novos=1');
    await listouCom({ status: '', visto: false });
    await vi.waitFor(() => expect(url()).toBe('?novos=1'));
  });

  it('selos com dica: "Pedidos que a equipe ainda não abriu" e as horas de parado da configuração; plural certo', async () => {
    contagens = { ...contagens, novos: 1, parados: 2 };
    abrirComUrl();
    const novo = await screen.findByRole('button', { name: '1 novo' });
    expect(novo).toHaveAttribute('title', 'Pedidos que a equipe ainda não abriu');
    await vi.waitFor(() => expect(screen.getByRole('button', { name: '2 parados' })).toHaveAttribute('title', 'Pedidos com mais de 48 horas sem avançar'));
  });

  it('lista vazia com filtro: "Nenhum pedido com esses filtros" e "Limpar filtros"; sem filtro: "Nenhum pedido ainda"; sem paginação "0–0"', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/pedidos/contagens') return contagens;
      return { pedidos: [], paginacao: { total: 0, pagina: 1, limite: 10, total_paginas: 1 } };
    });
    abrirComUrl('/gestor/pedidos?status=Entregue');
    expect(await screen.findByText('Nenhum pedido com esses filtros.')).toBeInTheDocument();
    expect(screen.queryByText(/0–0 de 0/)).not.toBeInTheDocument();
    const limpar = screen.getAllByRole('button', { name: 'Limpar filtros' });
    await userEvent.click(limpar[limpar.length - 1]);
    expect(await screen.findByText('Nenhum pedido ainda.')).toBeInTheDocument();
    expect(url()).toBe('');
  });
});
