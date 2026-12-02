import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../ManagerLayout', () => ({ useManager: () => ({ refreshCounters: vi.fn() }) }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }));

import Imports from '../Imports';
import MapasErp from './MapasErp';
import { confirmarComSenha, SENHA_TESTE } from '../../../test/exclusao';

const pag = (total: number) => ({ total, pagina: 1, limite: 10, total_paginas: 1 });
const MAPAS = [
  { id: 1, nome_erp: 'HIG. PESSOAL', id_categoria: 1, id_subcategoria: 5, categoria: 'Higiene', subcategoria: 'Sabonetes', pendente: false, total_produtos: 40 },
  { id: 2, nome_erp: 'GERIATRICO', id_categoria: null, id_subcategoria: null, categoria: null, subcategoria: null, pendente: true, total_produtos: 6 },
];
const FABRICANTES = [
  { id: 9, nome_erp: 'GRANADO PHARM', id_marca: 3, marca: { nome: 'Granado' }, pendente: false, total_produtos: 8 },
  { id: 10, nome_erp: 'NOVA LAB', id_marca: null, marca: null, pendente: true, total_produtos: 3 },
];
let chamadas: { metodo: string; caminho: string; query: string; corpo: unknown }[] = [];
const REGRAS = [
  { id: 21, palavra: 'HUGGIES', id_marca: 3, marca: { nome: 'Granado' }, prioridade: 5, ativo: true },
  { id: 22, palavra: 'PHEBO', id_marca: 3, marca: null, prioridade: 0, ativo: false },
];
let regras: typeof REGRAS = [];

beforeEach(() => {
  chamadas = [];
  regras = REGRAS.map((r) => ({ ...r }));
  toast.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://localhost');
    const caminho = u.pathname.replace('/api/v1', '');
    const metodo = init?.method ?? 'GET';
    chamadas.push({ metodo, caminho, query: u.search, corpo: init?.body ? JSON.parse(String(init.body)) : null });
    const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status });
    if (metodo === 'POST' && caminho === '/mapas/marcas-nome') {
      const corpo = JSON.parse(String(init!.body));
      const nova = { id: 31, marca: null, prioridade: 0, ...corpo };
      regras.push(nova);
      return json({ item: nova }, 201);
    }
    if (metodo === 'PUT') return json({ atualizados: 12 });
    if (metodo !== 'GET') return json({ mensagem: 'ok' }, metodo === 'POST' ? 201 : 200);
    const pend = u.searchParams.get('pendentes');
    const filtrar = <T extends { pendente: boolean }>(l: T[]) => (pend === 'true' ? l.filter((m) => m.pendente) : pend === 'false' ? l.filter((m) => !m.pendente) : l);
    if (caminho === '/mapas/categorias-erp') {
      const itens = filtrar(MAPAS);
      return json({ itens, paginacao: pag(itens.length) });
    }
    if (caminho === '/mapas/fabricantes') {
      const itens = filtrar(FABRICANTES);
      return json({ itens, paginacao: pag(itens.length) });
    }
    if (caminho === '/mapas/marcas-nome') return json({ itens: regras, paginacao: pag(regras.length) });
    if (caminho === '/mapas/abreviacoes') return json({ itens: [{ id: 4, palavra: 'SAB.', expansao: 'Sabonete', tipo: 'expandir' }], paginacao: pag(1) });
    if (caminho === '/categorias') return json({ categorias: [{ id_categoria: 1, nome: 'Higiene', slug: 'h', subcategorias: [{ id_categoria: 5, nome: 'Sabonetes', slug: 's' }] }, { id_categoria: 2, nome: 'Bebê', slug: 'b', subcategorias: [] }] });
    if (caminho === '/marcas') return json({ marcas: [{ id_marca: 3, nome: 'Granado', slug: 'granado' }] });
    if (caminho === '/importacoes') return json({ importacoes: [], paginacao: pag(0) });
    return json({ mensagem: 'não encontrado' }, 404);
  }));
});
afterEach(() => vi.unstubAllGlobals());

const linhaDe = async (texto: string) => (await screen.findByText(texto)).closest('tr, li')! as HTMLElement;
const abrirMenu = async (nome: string) => {
  await userEvent.click(await screen.findByRole('button', { name: `Ações de ${nome}` }));
  return screen.getByRole('menu', { name: `Ações de ${nome}` });
};

describe('Importação: uma tela guiada, sem abas no topo', () => {
  it('sem ?aba: assistente, sem abas, links no rodapé e faixa amarela com as categorias pendentes', async () => {
    render(<MemoryRouter initialEntries={['/gestor/importacao']}><Imports /></MemoryRouter>);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    const rodape = await screen.findByRole('navigation', { name: 'Mais da importação' });
    expect(within(rodape).getByRole('button', { name: 'Traduções do sistema da empresa' })).toBeInTheDocument();
    expect(within(rodape).getByRole('button', { name: 'Importações anteriores' })).toBeInTheDocument();
    const faixa = await screen.findByText('1 categoria ainda sem lugar no site.');
    expect(faixa.closest('[role="status"]')).toContainElement(screen.getByRole('link', { name: 'Resolver' }));
    expect(screen.getByRole('link', { name: 'Resolver' })).toHaveAttribute('href', '/gestor/importacao?aba=mapas');
  });

  it('?aba=mapas abre as traduções direto (compatível com os links antigos) e tem "Voltar para a importação"', async () => {
    render(<MemoryRouter initialEntries={['/gestor/importacao?aba=mapas']}><Imports /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Traduções do sistema da empresa' })).toBeInTheDocument();
    expect(await screen.findByText('GERIATRICO')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar para a importação' }));
    expect(await screen.findByRole('heading', { name: 'Importação de produtos' })).toBeInTheDocument();
  });

  it('?aba=historico abre as importações anteriores (fluxo antigo continua: carga rápida e sincronizações)', async () => {
    render(<MemoryRouter initialEntries={['/gestor/importacao?aba=historico']}><Imports /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Importações anteriores' })).toBeInTheDocument();
    expect(await screen.findByText('Nenhuma importação completa ainda.')).toBeInTheDocument();
    expect(screen.getByText('Modo avançado: carga rápida de planilha')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Histórico de sincronizações' })).toBeInTheDocument();
  });
});

describe('Traduções do sistema da empresa', () => {
  it('categorias: pendentes primeiro com "Vai para:" na linha; escolher salva e aplica aos produtos', async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Sem lugar no site (1)' })).toBeInTheDocument();
    const pendente = await linhaDe('GERIATRICO');
    expect(within(pendente).getByText('Vai para:')).toBeInTheDocument();
    await userEvent.selectOptions(within(pendente).getByRole('combobox', { name: 'Vai para: categoria do site para GERIATRICO' }), '2');
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'PUT')).toMatchObject({
      caminho: '/mapas/categorias-erp/2', corpo: { id_categoria: 2, id_subcategoria: null, aplicar_aos_produtos: true },
    }));
    expect(toast).toHaveBeenCalledWith('“GERIATRICO” vai para Bebê. 12 produtos atualizados.');
  });

  it('categorias: as já traduzidas ficam recolhidas, com o menu "⋯" (sem "Aplicar" enquanto nada mudou)', async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    const resumo = await screen.findByText('Já traduzidas (1)');
    expect(resumo.closest('details')).not.toHaveAttribute('open');
    const linha = await linhaDe('HIG. PESSOAL');
    expect(within(linha).getByText('Higiene > Sabonetes')).toBeInTheDocument();
    expect(within(linha).getByText('40')).toBeInTheDocument();
    const menu = await abrirMenu('HIG. PESSOAL');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Editar', 'Excluir']);
  });

  it('categorias: editada sem atualizar os produtos, a linha ganha "Aplicar aos produtos sem categoria" no menu', async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    await userEvent.click(within(await abrirMenu('HIG. PESSOAL')).getByRole('menuitem', { name: 'Editar' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Atualizar também os produtos/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toEqual({ id_categoria: 1, id_subcategoria: 5, aplicar_aos_produtos: false }));
    expect(toast).toHaveBeenCalledWith('Tradução salva.');
    await userEvent.click(within(await abrirMenu('HIG. PESSOAL')).getByRole('menuitem', { name: 'Aplicar aos produtos sem categoria' }));
    await vi.waitFor(() => expect(chamadas.filter((c) => c.metodo === 'PUT')[1]?.corpo).toEqual({ id_categoria: 1, id_subcategoria: 5, aplicar_aos_produtos: true }));
    expect(toast).toHaveBeenCalledWith('12 produtos sem categoria receberam “Higiene > Sabonetes”.');
  });

  it('fabricantes: pendente vai para uma marca nova na própria linha (nome_marca_nova); mapeado mostra a marca', async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    await userEvent.click(screen.getByRole('radio', { name: 'Fabricantes' }));
    expect(within(await linhaDe('GRANADO PHARM')).getByText('Granado')).toBeInTheDocument();
    const pendente = await linhaDe('NOVA LAB');
    await userEvent.selectOptions(within(pendente).getByRole('combobox', { name: 'Vai para: marca do site para NOVA LAB' }), '__nova__');
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'PUT')).toMatchObject({
      caminho: '/mapas/fabricantes/10', corpo: { nome_marca_nova: 'NOVA LAB', aplicar_aos_produtos: true },
    }));
  });

  it('abreviações: lista, adiciona e exclui pelo menu "⋯"', async () => {
    vi.stubGlobal('confirm', () => true);
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    await userEvent.click(screen.getByRole('radio', { name: 'Abreviações' }));
    const linha = await linhaDe('SAB.');
    expect(within(linha).getByText('Sabonete')).toBeInTheDocument();
    expect(within(linha).getByText('Expandir')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar abreviação' }));
    const form = screen.getByRole('form', { name: 'Nova abreviação' });
    await userEvent.type(within(form).getByRole('textbox', { name: 'Abreviação' }), 'RP.');
    await userEvent.type(within(form).getByRole('textbox', { name: 'Quer dizer' }), 'Fralda Geriátrica');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'POST')).toMatchObject({
      caminho: '/mapas/abreviacoes', corpo: { palavra: 'RP.', expansao: 'Fralda Geriátrica', tipo: 'expandir' },
    }));

    await userEvent.click(await screen.findByRole('button', { name: 'Ações da abreviação SAB.' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    await confirmarComSenha();
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'DELETE')).toMatchObject({ caminho: '/mapas/abreviacoes/4', corpo: { senha_confirmacao: SENHA_TESTE } }));
  });

  it('o menu "⋯" fecha com Esc e devolve o foco ao botão', async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    await abrirMenu('HIG. PESSOAL');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ações de HIG. PESSOAL' })[0]).toHaveFocus();
  });

  it('rota com erro: mostra o estado de erro com "Tentar de novo"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ mensagem: 'Rota não encontrada.', codigo: 'NAO_ENCONTRADO' }), { status: 404 })));
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    expect((await screen.findAllByText('Rota não encontrada.')).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Tentar de novo' }).length).toBeGreaterThan(0);
  });

  it('503 MIGRATIONS_PENDENTES vira a mensagem de sistema em atualização', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ mensagem: 'Migrations pendentes.', codigo: 'MIGRATIONS_PENDENTES' }), { status: 503 })));
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    expect((await screen.findAllByText('O sistema está sendo atualizado. Fale com a equipe técnica.')).length).toBeGreaterThan(0);
  });
});

describe('Traduções: marcas por palavra no nome', () => {
  const abrirAba = async () => {
    render(<MemoryRouter><MapasErp /></MemoryRouter>);
    await userEvent.click(screen.getByRole('radio', { name: 'Marcas por palavra' }));
    return screen.findByText('HUGGIES');
  };
  const linha = (palavra: string) => screen.getByText(palavra).closest('tr')! as HTMLElement;
  const puts = () => chamadas.filter((c) => c.metodo === 'PUT');

  it('sub-aba nova entre Fabricantes e Abreviações; tabela com palavra, marca, prioridade e liga/desliga', async () => {
    await abrirAba();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Categorias', 'Fabricantes', 'Marcas por palavra', 'Abreviações']);
    expect(chamadas.some((c) => c.metodo === 'GET' && c.caminho === '/mapas/marcas-nome')).toBe(true);
    const cab = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(cab).toEqual(['Palavra no nome', 'Vai para a marca', 'Prioridade', 'Ligada', 'Ações']);
    expect(within(linha('HUGGIES')).getByText('Granado')).toBeInTheDocument();
    expect(within(linha('HUGGIES')).getByText('5')).toBeInTheDocument();
    expect(within(linha('HUGGIES')).getByRole('switch', { name: 'Regra HUGGIES ligada' })).toHaveAttribute('aria-checked', 'true');
    // Marca sem objeto na resposta: o nome vem da lista de marcas pelo id_marca.
    await vi.waitFor(() => expect(within(linha('PHEBO')).getByText('Granado')).toBeInTheDocument());
    expect(within(linha('PHEBO')).getByRole('switch', { name: 'Regra PHEBO ligada' })).toHaveAttribute('aria-checked', 'false');
    // Nada alterado ainda: nenhum "Aplicar aos produtos".
    expect(screen.queryByRole('button', { name: /Aplicar a regra/ })).not.toBeInTheDocument();
  });

  it('desligar e ligar mandam PUT { ativo }; ao ligar, só aquela linha ganha "Aplicar aos produtos"', async () => {
    await abrirAba();
    await userEvent.click(within(linha('HUGGIES')).getByRole('switch'));
    await vi.waitFor(() => expect(puts().slice(-1)[0]).toMatchObject({ caminho: '/mapas/marcas-nome/21', corpo: { ativo: false } }));
    expect(screen.queryByRole('button', { name: /Aplicar a regra/ })).not.toBeInTheDocument();
    await userEvent.click(within(linha('PHEBO')).getByRole('switch'));
    await vi.waitFor(() => expect(puts().slice(-1)[0]).toMatchObject({ caminho: '/mapas/marcas-nome/22', corpo: { ativo: true } }));
    const aplicar = await within(linha('PHEBO')).findByRole('button', { name: 'Aplicar a regra PHEBO aos produtos' });
    expect(within(linha('HUGGIES')).queryByRole('button', { name: /Aplicar/ })).not.toBeInTheDocument();
    await userEvent.click(aplicar);
    await vi.waitFor(() => expect(puts().slice(-1)[0]).toMatchObject({ caminho: '/mapas/marcas-nome/22', corpo: { aplicar_aos_produtos: true } }));
    expect(toast).toHaveBeenCalledWith('12 produtos receberam a marca “Granado”.');
    await vi.waitFor(() => expect(within(linha('PHEBO')).queryByRole('button', { name: /Aplicar/ })).not.toBeInTheDocument());
  });

  it('nova regra: valida, manda POST { palavra, id_marca, prioridade, ativo } e a linha nova oferece "Aplicar aos produtos"', async () => {
    await abrirAba();
    await userEvent.click(screen.getByRole('button', { name: 'Nova regra' }));
    const form = screen.getByRole('form', { name: 'Nova regra de marca' });
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Digite a palavra que aparece no nome do produto.');
    await userEvent.type(within(form).getByLabelText('Palavra no nome'), ' bic ');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Escolha a marca.');
    await userEvent.selectOptions(within(form).getByLabelText('Vai para a marca'), '3');
    await userEvent.type(within(form).getByLabelText('Prioridade'), '10');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'POST')).toMatchObject({
      caminho: '/mapas/marcas-nome', corpo: { palavra: 'bic', id_marca: 3, prioridade: 10, ativo: true },
    }));
    expect(await within(await screen.findByText('bic').then((e) => e.closest('tr')!)).findByRole('button', { name: 'Aplicar a regra bic aos produtos' })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Nova regra de marca' })).not.toBeInTheDocument();
  });

  it('editar manda PUT sem aplicar e marca a linha; excluir pede confirmação e manda DELETE', async () => {
    vi.stubGlobal('confirm', () => true);
    await abrirAba();
    await userEvent.click(within(linha('HUGGIES')).getByRole('button', { name: 'Ações da regra HUGGIES' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Editar' }));
    const form = screen.getByRole('form', { name: 'Editar a regra HUGGIES' });
    const prio = within(form).getByLabelText('Prioridade');
    // Fora de 0 a 999 o próprio campo (min/max) não deixa enviar.
    expect(prio).toHaveAttribute('min', '0');
    expect(prio).toHaveAttribute('max', '999');
    await userEvent.clear(prio);
    await userEvent.type(prio, '7');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(puts().slice(-1)[0]).toMatchObject({ caminho: '/mapas/marcas-nome/21', corpo: { palavra: 'HUGGIES', id_marca: 3, prioridade: 7 } }));
    expect(puts().slice(-1)[0]!.corpo).not.toHaveProperty('aplicar_aos_produtos');
    expect(await within(linha('HUGGIES')).findByRole('button', { name: 'Aplicar a regra HUGGIES aos produtos' })).toBeInTheDocument();

    await userEvent.click(within(linha('PHEBO')).getByRole('button', { name: 'Ações da regra PHEBO' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    await confirmarComSenha();
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'DELETE')).toMatchObject({ caminho: '/mapas/marcas-nome/22', corpo: { senha_confirmacao: SENHA_TESTE } }));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Regra excluída.'));
  });

  it('servidor recusa ligar: a chave volta como estava', async () => {
    await abrirAba();
    vi.mocked(fetch).mockImplementationOnce(async () => new Response(JSON.stringify({ mensagem: 'Marca inativa.' }), { status: 422 }));
    await userEvent.click(within(linha('PHEBO')).getByRole('switch'));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Marca inativa.', 'error'));
    expect(within(linha('PHEBO')).getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    expect(within(linha('PHEBO')).queryByRole('button', { name: /Aplicar/ })).not.toBeInTheDocument();
  });

  it('?aba=mapas&tipo=marcas-nome abre direto a sub-aba', async () => {
    render(<MemoryRouter initialEntries={['/gestor/importacao?aba=mapas&tipo=marcas-nome']}><Imports /></MemoryRouter>);
    expect(await screen.findByText('HUGGIES')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Marcas por palavra' })).toHaveAttribute('aria-checked', 'true');
  });
});
