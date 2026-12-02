import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, api: { get: vi.fn() } };
});

import { api } from '../api/client';
import { PADRAO_ABERTURA, PADRAO_BENEFICIOS, PADRAO_FAIXA } from '../data/paginaInicial';
import { limparBlocosHome } from '../hooks/useBlocosHome';
import Benefits from './Benefits';
import Hero from './Hero';
import ZoomBanner from './ZoomBanner';

const loja = () => render(<MemoryRouter><Hero /><ZoomBanner /><Benefits /></MemoryRouter>);

beforeEach(() => limparBlocosHome());
afterEach(() => vi.mocked(api.get).mockReset());

describe('Página inicial da loja lendo os blocos do CMS', () => {
  it('usa os blocos ligados e cai no padrão campo a campo', async () => {
    vi.mocked(api.get).mockResolvedValue({ blocos: [
      { chave: 'home.abertura', ativo: true, conteudo: { titulo: 'Tudo para sua farmácia', subtitulo: null, botao_texto: 'Ver bebê', botao_destino: { tipo: 'categoria', id: 3, link: '/categoria/bebe' }, imagens: [] } },
      { chave: 'home.faixa', ativo: false, conteudo: { titulo: 'Desligada', imagens: [] } },
      { chave: 'home.beneficios', ativo: true, conteudo: { itens: [{ titulo: 'Entrega rápida', texto: null }] } },
    ] });
    loja();
    expect(await screen.findByRole('heading', { level: 1, name: 'Tudo para sua farmácia' })).toBeInTheDocument();
    expect(screen.getByText(PADRAO_ABERTURA.subtitulo)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver bebê' })).toHaveAttribute('href', '/categoria/bebe');
    // Bloco desligado: a faixa fica no padrão.
    expect(screen.getByRole('heading', { level: 2, name: PADRAO_FAIXA.titulo })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Entrega rápida' })).toBeInTheDocument();
    expect(screen.getByText(PADRAO_BENEFICIOS[0].texto)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: PADRAO_BENEFICIOS[1].titulo })).toBeInTheDocument();
  });

  it('API fora do ar: mostra todo o padrão', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    loja();
    expect(await screen.findByRole('heading', { level: 1, name: PADRAO_ABERTURA.titulo })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver ofertas' })).toHaveAttribute('href', '#produtos');
  });

  it('sem piscar: na primeira visita o texto fica escondido até a resposta; na próxima, o guardado aparece na hora', async () => {
    let responder: (v: unknown) => void = () => {};
    vi.mocked(api.get).mockReturnValue(new Promise((r) => { responder = r; }));
    const { unmount } = loja();
    expect(screen.getByRole('heading', { level: 1, hidden: true }).closest('.invisible')).not.toBeNull();
    responder({ blocos: [{ chave: 'home.faixa', ativo: true, conteudo: { titulo: 'Faixa nova', imagens: [] } }] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Faixa nova' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).closest('.invisible')).toBeNull();
    unmount();
    loja();
    // Já vem da última resposta, sem esperar.
    expect(screen.getByRole('heading', { level: 2, name: 'Faixa nova' }).closest('.invisible')).toBeNull();
  });
});
