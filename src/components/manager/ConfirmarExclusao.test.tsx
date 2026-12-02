import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ usuario: undefined as undefined | null | { pode_excluir?: boolean }, toast: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useUsuarioOpcional: () => m.usuario }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => m.toast }));

import { ApiError } from '../../api/client';
import { podeExcluir } from '../../utils/exclusao';
import { useExclusao } from './ConfirmarExclusao';

function Tela({ excluir, depois }: { excluir: (c: { senha_confirmacao: string }) => Promise<unknown>; depois?: () => void }) {
  const exc = useExclusao();
  return (
    <>
      {exc.pode ? <button type="button" onClick={() => exc.pedir({ alvo: 'Campanha “Verão”', descricao: 'Os produtos não são afetados.', excluir, sucesso: 'Campanha excluída.', depois })}>Excluir campanha</button>
        : <p>Sem botão de excluir</p>}
      {exc.janela}
    </>
  );
}

const janela = () => screen.getByRole('dialog', { name: 'Digite a sua senha para excluir' });
const abrir = async (excluir: (c: { senha_confirmacao: string }) => Promise<unknown>, depois?: () => void) => {
  render(<Tela excluir={excluir} depois={depois} />);
  await userEvent.click(screen.getByRole('button', { name: 'Excluir campanha' }));
  return janela();
};
const digitarEExcluir = async (senha: string) => {
  await userEvent.type(within(janela()).getByLabelText(/Sua senha/), senha);
  await userEvent.click(within(janela()).getByRole('button', { name: 'Excluir' }));
};

beforeEach(() => {
  m.usuario = { pode_excluir: true };
  m.toast.mockReset();
});

describe('Janela única de exclusão com senha', () => {
  it('mostra o que vai ser excluído, pede a senha e manda senha_confirmacao; depois mostra "Excluído" e fecha', async () => {
    const excluir = vi.fn().mockResolvedValue({ mensagem: 'ok' });
    const depois = vi.fn();
    const j = await abrir(excluir, depois);
    expect(within(j).getByText('Campanha “Verão”')).toBeInTheDocument();
    expect(within(j).getByText('Os produtos não são afetados.')).toBeInTheDocument();
    expect(within(j).getByLabelText(/Sua senha/)).toHaveFocus();
    await digitarEExcluir('segredo123');
    expect(excluir).toHaveBeenCalledWith({ senha_confirmacao: 'segredo123' });
    expect(await within(janela()).findByRole('button', { name: 'Excluído' })).toBeDisabled();
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(depois).toHaveBeenCalledTimes(1);
    expect(m.toast).toHaveBeenCalledWith('Campanha excluída.');
  });

  it('sem senha não chama o servidor', async () => {
    const excluir = vi.fn();
    await abrir(excluir);
    await userEvent.click(within(janela()).getByRole('button', { name: 'Excluir' }));
    expect(within(janela()).getByRole('alert')).toHaveTextContent('Digite a sua senha.');
    expect(excluir).not.toHaveBeenCalled();
  });

  it('enquanto exclui, o botão trava e mostra "Excluindo…"', async () => {
    let terminar: (v: unknown) => void = () => {};
    const excluir = vi.fn(() => new Promise((r) => { terminar = r; }));
    await abrir(excluir);
    await digitarEExcluir('x');
    const botao = within(janela()).getByRole('button', { name: 'Excluindo…' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-busy', 'true');
    expect(within(janela()).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    terminar({});
    expect(await within(janela()).findByRole('button', { name: 'Excluído' })).toBeInTheDocument();
  });

  it('401: "Senha incorreta", a janela fica aberta, o campo é limpo e dá para tentar de novo', async () => {
    const excluir = vi.fn()
      .mockRejectedValueOnce(new ApiError(401, 'Senha incorreta. A exclusão não foi feita.', 'SENHA_CONFIRMACAO_INVALIDA'))
      .mockResolvedValueOnce({});
    await abrir(excluir);
    await digitarEExcluir('errada');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Senha incorreta. Confira e digite de novo.');
    expect(within(janela()).getByLabelText(/Sua senha/)).toHaveValue('');
    await digitarEExcluir('certa');
    expect(excluir).toHaveBeenLastCalledWith({ senha_confirmacao: 'certa' });
    expect(await within(janela()).findByRole('button', { name: 'Excluído' })).toBeInTheDocument();
  });

  it('403: explica que falta a permissão', async () => {
    await abrir(vi.fn().mockRejectedValue(new ApiError(403, 'Você não tem permissão para excluir.', 'SEM_PERMISSAO_EXCLUIR')));
    await digitarEExcluir('x');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Você não tem permissão para excluir. Peça a quem gerencia a equipe.');
  });

  it('409: mostra a mensagem do servidor (ou uma clara, se vier genérica)', async () => {
    const excluir = vi.fn()
      .mockRejectedValueOnce(new ApiError(409, 'A categoria tem 3 produtos. Desative em vez de excluir.', 'CONFLITO'))
      .mockRejectedValueOnce(new ApiError(409, 'Algo deu errado. Tente novamente.', 'ERRO'));
    await abrir(excluir);
    await digitarEExcluir('x');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('A categoria tem 3 produtos. Desative em vez de excluir.');
    await digitarEExcluir('x');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Não dá para excluir: ainda está em uso.');
  });

  it('429: muitas tentativas mostra a mensagem do servidor', async () => {
    await abrir(vi.fn().mockRejectedValue(new ApiError(429, 'Muitas tentativas com a senha errada. Tente novamente em alguns minutos.', 'MUITAS_TENTATIVAS')));
    await digitarEExcluir('x');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Muitas tentativas com a senha errada.');
  });

  it('a senha não fica guardada: nada no localStorage/sessionStorage nem no console', async () => {
    const log = vi.spyOn(console, 'log');
    const info = vi.spyOn(console, 'info');
    await abrir(vi.fn().mockRejectedValue(new ApiError(401, 'Senha incorreta.', 'SENHA_CONFIRMACAO_INVALIDA')));
    await digitarEExcluir('segredo-unico-123');
    await within(janela()).findByRole('alert');
    const guardado = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(guardado).not.toContain('segredo-unico-123');
    expect([...log.mock.calls, ...info.mock.calls].flat().join(' ')).not.toContain('segredo-unico-123');
    log.mockRestore();
    info.mockRestore();
  });

  it('Cancelar e Esc fecham sem excluir', async () => {
    const excluir = vi.fn();
    await abrir(excluir);
    await userEvent.click(within(janela()).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Excluir campanha' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(excluir).not.toHaveBeenCalled();
  });

  it('sem a permissão (pode_excluir: false) o botão de excluir não aparece', () => {
    m.usuario = { pode_excluir: false };
    render(<Tela excluir={vi.fn()} />);
    expect(screen.getByText('Sem botão de excluir')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir campanha' })).not.toBeInTheDocument();
  });

  it('podeExcluir: false esconde; sem o campo (back antigo) mostra e o back decide; sem login esconde', () => {
    expect(podeExcluir({ pode_excluir: false })).toBe(false);
    expect(podeExcluir({ pode_excluir: true })).toBe(true);
    expect(podeExcluir({})).toBe(true);
    expect(podeExcluir(null)).toBe(false);
  });
});
