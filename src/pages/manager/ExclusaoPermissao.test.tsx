import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sessao = vi.hoisted(() => ({ usuario: { pode_excluir: false } as { pode_excluir?: boolean } }));
vi.mock('../../context/AuthContext', () => ({ useUsuarioOpcional: () => sessao.usuario }));
vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});

import { api } from '../../api/client';
import Campaigns from './Campaigns';
import Taxonomies from './Taxonomies';

const CAMPANHA = { id_campanha: 1, titulo: 'Verão', selo: 'Oferta', situacao: 'ativa', inicio_em: '2026-12-01T00:00:00.000Z', fim_em: '2026-12-31T00:00:00.000Z', produtos: [], total_produtos: 0 };

beforeEach(() => {
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
    if (path === '/campanhas') return { campanhas: [CAMPANHA] };
    if (path === '/categorias') return { categorias: [{ id_categoria: 1, nome: 'Bebidas', slug: 'bebidas', ativo: true, total_produtos: 0, id_pai: null }] };
    if (path === '/marcas') return { marcas: [{ id_marca: 2, nome: 'Marca Beta', slug: 'marca-beta', ativo: true, total_produtos: 0 }] };
    return {};
  });
});

describe('Sem a permissão de excluir, os botões de excluir somem', () => {
  it('Campanhas: sem "Excluir a campanha"; com a permissão, o botão volta', async () => {
    const { unmount } = render(<MemoryRouter><Campaigns /></MemoryRouter>);
    expect(await screen.findByText('Verão')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editar/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir a campanha Verão' })).not.toBeInTheDocument();
    unmount();
    sessao.usuario = { pode_excluir: true };
    render(<MemoryRouter><Campaigns /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: 'Excluir a campanha Verão' })).toBeInTheDocument();
    sessao.usuario = { pode_excluir: false };
  });

  it('Categorias e marcas: renomear e ativar ficam; excluir some', async () => {
    render(<Taxonomies />);
    expect(await screen.findByText('Marca Beta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar Marca Beta' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir Marca Beta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Excluir / })).not.toBeInTheDocument();
  });
});
