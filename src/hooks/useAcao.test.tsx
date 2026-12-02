import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toast = vi.fn();
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }));

import ToggleSalvando from '../components/manager/ToggleSalvando';
import { TEMPO_CONFIRMACAO, useAcao } from './useAcao';

let chamada: ReturnType<typeof vi.fn>;

function Linha() {
  const acao = useAcao();
  const [ativo, setAtivo] = useState(true);
  const mudar = (v: boolean) => {
    const antes = ativo;
    void acao.executar('p-1', {
      aplicar: () => setAtivo(v),
      reverter: () => setAtivo(antes),
      chamada,
      sucesso: v ? 'Produto ativado' : 'Produto desativado',
      desfazer: () => setAtivo(antes),
    });
  };
  return <ToggleSalvando checked={ativo} label="Ativo" onChange={mudar} estado={acao.estado('p-1')} />;
}

beforeEach(() => toast.mockReset());
afterEach(() => vi.useRealTimers());

describe('useAcao + ToggleSalvando', () => {
  it('muda na hora, mostra "Salvando", trava, depois ✓ por 1,5 s e aviso com "Desfazer"', async () => {
    let responder: () => void = () => {};
    chamada = vi.fn(() => new Promise<void>((r) => { responder = r; }));
    render(<Linha />);
    const chave = screen.getByRole('switch', { name: 'Ativo' });
    await userEvent.click(chave);
    expect(chave).toHaveAttribute('aria-checked', 'false'); // otimista
    expect(screen.getByRole('status', { name: 'Salvando' })).toBeInTheDocument();
    expect(chave).toBeDisabled();
    // Clique duplo enquanto salva: ignorado.
    await userEvent.click(chave);
    expect(chamada).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    await act(async () => { responder(); });
    expect(screen.getByRole('status', { name: 'Salvo' })).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith('Produto desativado', 'success', { acao: { rotulo: 'Desfazer', onClick: expect.any(Function) } });
    act(() => { vi.advanceTimersByTime(TEMPO_CONFIRMACAO); });
    expect(screen.queryByRole('status', { name: 'Salvo' })).not.toBeInTheDocument();
    // "Desfazer" volta como estava.
    act(() => toast.mock.calls[0][2].acao.onClick());
    expect(chave).toHaveAttribute('aria-checked', 'true');
  });

  it('erro do servidor: volta como estava e mostra o erro', async () => {
    chamada = vi.fn(() => Promise.reject(new Error('Sem conexão')));
    render(<Linha />);
    const chave = screen.getByRole('switch', { name: 'Ativo' });
    await userEvent.click(chave);
    await vi.waitFor(() => expect(chave).toHaveAttribute('aria-checked', 'true'));
    expect(toast).toHaveBeenCalledWith(expect.any(String), 'error');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(chave).not.toBeDisabled();
  });
});
