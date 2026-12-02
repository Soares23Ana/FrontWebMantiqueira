import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../context/ToastContext', () => ({ useToast: () => vi.fn() }));
vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, baixarArquivo: vi.fn(async () => undefined) };
});

import { baixarArquivo } from '../../api/client';
import { AJUDA, chaveAjuda } from '../../data/ajuda';
import HelpButton from './HelpButton';

const abrir = () => render(<MemoryRouter><HelpButton ajuda={AJUDA.importacao} /></MemoryRouter>);

describe('HelpButton', () => {
  it('a rota do gestor escolhe a ajuda da tela', () => {
    expect(chaveAjuda('/gestor/importacao')).toBe('importacao');
    expect(AJUDA[chaveAjuda('/gestor/clientes')].titulo).toBe('Clientes');
  });

  it('"?" abre o painel com o acordeão; a primeira pergunta já vem aberta e com foco', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda: Importação de produtos' }));
    const painel = screen.getByRole('dialog', { name: 'Ajuda: Importação de produtos' });
    const perguntas = within(painel).getAllByRole('button', { expanded: false }).concat(within(painel).getAllByRole('button', { expanded: true }));
    expect(perguntas.length).toBe(AJUDA.importacao.perguntas.length);
    const primeira = within(painel).getByRole('button', { name: 'Como preparo a planilha?' });
    expect(primeira).toHaveAttribute('aria-expanded', 'true');
    expect(primeira).toHaveFocus();
    expect(within(painel).getByRole('region', { name: 'Como preparo a planilha?' })).toBeVisible();
  });

  it('teclado: setas e End movem entre as perguntas; Enter abre; Esc fecha e devolve o foco', async () => {
    abrir();
    const botao = screen.getByRole('button', { name: /^Ajuda/ });
    await userEvent.click(botao);
    await userEvent.keyboard('{ArrowDown}');
    const segunda = screen.getByRole('button', { name: 'Como devo nomear as fotos?' });
    expect(segunda).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(segunda).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Como preparo a planilha?' })).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('button', { name: 'Quais são os limites?' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(botao).toHaveFocus());
  });

  it('conteúdo da Importação: modelo para baixar e limites', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: /^Ajuda/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Baixar o modelo da planilha' }));
    expect(baixarArquivo).toHaveBeenCalledWith('/importacoes/modelos/completo.xlsx', 'modelo-planilha-completa.xlsx');
    await userEvent.click(screen.getByRole('button', { name: 'Quais são os limites?' }));
    expect(screen.getByText(/10 MB.*200 MB.*5\.000 fotos/)).toBeVisible();
  });
});
