import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./ManagerLayout', () => ({ useManager: () => ({ refreshCounters: vi.fn() }) }));
vi.mock('../../utils/csv', () => ({ downloadCsv: vi.fn() }));
vi.mock('./Taxonomies', () => ({ default: () => <p>Tela de categorias e marcas</p> }));

import Products from './Products';

const PRODUTO = {
  id_produto: 7, sku: 'SKU-7', codigo_barras: '7896007554560', nome: 'Sabonete Rosa', descricao: null, destaques: [], imagem_url: '/img/a.webp', sem_foto: false,
  ativo: true, estoque: 50, estoque_minimo: 5, multiplo_venda: 1, disponibilidade: 'disponivel', categoria: null, subcategoria: null, marca: null,
};

let enviados: { metodo: string; url: string; corpo: unknown }[] = [];

beforeEach(() => {
  enviados = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://localhost');
    const metodo = init?.method ?? 'GET';
    const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
    if (metodo !== 'GET') {
      const corpo = init?.body ? JSON.parse(String(init.body)) : null;
      enviados.push({ metodo, url: u.pathname, corpo });
      if (corpo?.codigo_barras === '12345678') {
        return json({ mensagem: 'Verifique os campos.', codigo: 'VALIDACAO', detalhes: [{ campo: 'codigo_barras', mensagem: 'Este código de barras já está no produto SKU-9.' }] }, 422);
      }
      return json({ mensagem: 'ok', id_produto: 7 });
    }
    if (u.pathname.endsWith('/produtos')) {
      return json({ produtos: [PRODUTO], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } });
    }
    if (u.pathname.endsWith('/categorias')) return json({ categorias: [] });
    if (u.pathname.endsWith('/marcas')) return json({ marcas: [] });
    return json({});
  }));
});
afterEach(() => vi.unstubAllGlobals());

const abrirEdicao = async () => {
  render(<MemoryRouter><Products /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'Editar Sabonete Rosa' }));
  return screen.getByRole('dialog', { name: 'Editar produto' });
};

describe('Código de barras (EAN) no cadastro de produtos', () => {
  it('a lista mostra o código embaixo do SKU e a busca avisa que procura por código de barras', async () => {
    render(<MemoryRouter><Products /></MemoryRouter>);
    const linha = (await screen.findByText('Sabonete Rosa')).closest('tr')!;
    expect(within(linha).getByText('EAN 7896007554560')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar por nome, SKU ou código de barras')).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText('Buscar por nome, SKU ou código de barras'), '7896007554560');
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('busca=7896007554560'))).toBe(true));
  });

  it('aceita só dígitos, valida 8 a 14 antes de enviar e grava no PATCH', async () => {
    const modal = await abrirEdicao();
    const campo = within(modal).getByLabelText(/Código de barras \(EAN\)/);
    expect(campo).toHaveValue('7896007554560');

    await userEvent.clear(campo);
    await userEvent.type(campo, '78a9-6');
    expect(campo).toHaveValue('7896'); // letras e traços não entram
    await userEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    expect(await within(modal).findByText('Use só números, de 8 a 14 dígitos.')).toBeInTheDocument();
    expect(enviados).toHaveLength(0);

    await userEvent.type(campo, '0000');
    await userEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toMatchObject({ metodo: 'PATCH', url: '/api/v1/produtos/7', corpo: { codigo_barras: '78960000' } });
  });

  it('mostra embaixo do campo o erro que a API devolve no 422', async () => {
    const modal = await abrirEdicao();
    const campo = within(modal).getByLabelText(/Código de barras \(EAN\)/);
    await userEvent.clear(campo);
    await userEvent.type(campo, '12345678');
    await userEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    expect(await within(modal).findByText('Este código de barras já está no produto SKU-9.')).toBeInTheDocument();
  });

  it('campo vazio envia codigo_barras: null (tirar o código do produto)', async () => {
    const modal = await abrirEdicao();
    await userEvent.clear(within(modal).getByLabelText(/Código de barras \(EAN\)/));
    await userEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect((enviados[0].corpo as { codigo_barras: unknown }).codigo_barras).toBeNull();
  });
});
