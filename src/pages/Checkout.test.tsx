import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { cart } = vi.hoisted(() => ({
  cart: {
    items: [{ id_produto: 7, quantidade: 48, nome: 'Fralda Teste G', imagem_url: null, multiplo_venda: 12 }],
    setQuantity: vi.fn(), remove: vi.fn(), clear: vi.fn(),
  },
}));

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, request: vi.fn(), api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../context/CartContext', () => ({ useCart: () => cart }));
vi.mock('../context/StoreContext', () => ({ useStore: () => ({ config: { whatsapp: '5519900000000' } }) }));
vi.mock('../utils/events', () => ({ track: vi.fn() }));

import { api, ApiError, request } from '../api/client';
import Checkout from './Checkout';

const ENDERECO = { id_endereco: 1, cep: '13870-000', logradouro: 'Rua A', numero: '10', complemento: null, bairro: 'Centro', cidade: 'São João', estado: 'SP', referencia: null, principal: true };

beforeEach(() => {
  vi.mocked(request).mockReset();
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/minha-conta/enderecos') return { enderecos: [ENDERECO] };
    if (path === '/pedidos/datas-entrega') {
      return { prazo_minimo_dias_uteis: 2, primeira_data: '2026-12-03', ultima_data: '2026-12-04', datas: ['2026-12-03', '2026-12-04'] };
    }
    throw new Error(`rota inesperada ${path}`);
  });
});

const abrir = () => render(<MemoryRouter><Checkout /></MemoryRouter>);

describe('Checkout: data de entrega', () => {
  it('é um select com "Sem preferência" e as datas da API no formato "qui., 03/12", com o aviso fixo', async () => {
    abrir();
    const select = screen.getByLabelText(/Data de entrega desejada/);
    expect(select.tagName).toBe('SELECT');
    expect(await within(select).findByRole('option', { name: 'qui., 03/12' })).toHaveValue('2026-12-03');
    expect(within(select).getByRole('option', { name: 'Sem preferência' })).toHaveValue('');
    expect(within(select).getByRole('option', { name: 'sex., 04/12' })).toBeInTheDocument();
    expect(screen.getByText('Data desejada: a Mantiqueira confirma o prazo com você.')).toBeInTheDocument();
    expect(document.querySelector('input[type="date"]')).toBeNull();
  });

  it('envia a data escolhida e mostra o erro 422 da data embaixo do campo', async () => {
    vi.mocked(request).mockRejectedValueOnce(new ApiError(422, 'Dados inválidos.', 'VALIDACAO', [{ campo: 'data_entrega_desejada', mensagem: 'Escolha uma data a partir de 03/12.' }]));
    abrir();
    const select = screen.getByLabelText(/Data de entrega desejada/);
    await within(select).findByRole('option', { name: 'qui., 03/12' });
    await userEvent.selectOptions(select, '2026-12-04');
    await screen.findByText(/Rua A, 10/);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    expect(request).toHaveBeenCalledWith('/pedidos', expect.objectContaining({ body: expect.objectContaining({ data_entrega_desejada: '2026-12-04' }) }));
    expect(await screen.findByText('Escolha uma data a partir de 03/12.')).toBeInTheDocument();
  });

  it('se as datas não carregarem, continua com "Sem preferência" e oferece tentar de novo', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/minha-conta/enderecos') return { enderecos: [ENDERECO] };
      throw new ApiError(404, 'Rota não encontrada.', 'NAO_ENCONTRADO');
    });
    abrir();
    expect(await screen.findByText(/Não foi possível carregar as datas agora/)).toBeInTheDocument();
    expect(within(screen.getByLabelText(/Data de entrega desejada/)).getAllByRole('option')).toHaveLength(1);
  });
});

describe('Checkout: estoque insuficiente', () => {
  it('mostra a mensagem sem sugerir metade, começa no menor múltiplo e mantém Remover e o WhatsApp', async () => {
    vi.mocked(request).mockRejectedValueOnce(new ApiError(409, 'Alguns itens não estão disponíveis.', 'ITENS_INDISPONIVEIS', [
      { id_produto: 7, sku: 'FR-G', nome: 'Fralda Teste G', solicitado: 48, multiplo_venda: 12, disponibilidade: 'ultimas_unidades', motivo: 'estoque_insuficiente' },
    ]));
    abrir();
    await screen.findByText(/Rua A, 10/);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    expect(await screen.findByText(/Não temos essa quantidade disponível agora\. Reduza a quantidade ou fale com a equipe\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Nova quantidade de Fralda Teste G')).toHaveValue(12);
    expect(screen.getByRole('button', { name: 'Remover' })).toBeInTheDocument();
    const whats = screen.getByRole('link', { name: 'Falar com a equipe no WhatsApp' });
    expect(whats.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5519900000000\?text=/);
    expect(decodeURIComponent(whats.getAttribute('href')!)).toContain('Fralda Teste G');

    await userEvent.click(screen.getByRole('button', { name: 'Usar esta quantidade' }));
    expect(cart.setQuantity).toHaveBeenCalledWith(7, 12);
  });
});
