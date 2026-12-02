import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, login, expiredMessage: null }) }));
vi.mock('../context/StoreContext', () => ({ useStore: () => ({ config: { whatsapp: '5519982224290' } }) }));
vi.mock('../components/Logo', () => ({ default: () => null }));

import { api, ApiError } from '../api/client';
import Login, { formatarIdentificadorAoSair, identificadorParaApi } from './Login';

const MENSAGEM = 'Se o CNPJ estiver cadastrado, a equipe da Mantiqueira vai entrar em contato pelo WhatsApp para enviar o link.';
// Senha fictícia, só para os testes.
const SENHA = 'senha-de-teste-123';

function abrir() {
  render(<MemoryRouter><Login /></MemoryRouter>);
}
const campo = () => screen.getByLabelText(/^CNPJ/) as HTMLInputElement;

beforeEach(() => {
  login.mockReset();
});

describe('Login: campo só de CNPJ', () => {
  it('o campo se chama "CNPJ" e a validação fala só de CNPJ', async () => {
    abrir();
    expect(screen.getAllByLabelText(/^CNPJ/)[0]).toBeInTheDocument();
    expect(screen.queryByText(/e-mail/i)).not.toBeInTheDocument();
    expect(campo()).toHaveAttribute('placeholder', '00.000.000/0000-00');
    await userEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(screen.getByText('Informe seu CNPJ.')).toBeInTheDocument();
  });

  it('é texto livre: aceita "@" e letras sem "comer" caracteres, com teclado de texto e sem correção', async () => {
    abrir();
    expect(campo()).toHaveAttribute('inputmode', 'text');
    expect(campo()).toHaveAttribute('autocapitalize', 'none');
    expect(campo()).toHaveAttribute('autocomplete', 'username');
    expect(campo()).toHaveAttribute('spellcheck', 'false');
    await userEvent.type(campo(), 'equipe.teste@exemplo.com');
    expect(campo()).toHaveValue('equipe.teste@exemplo.com');
  });

  it('enquanto digita um CNPJ não aplica máscara; ao sair do campo, CNPJ válido ganha a máscara', async () => {
    abrir();
    await userEvent.type(campo(), '11222333000181');
    expect(campo()).toHaveValue('11222333000181');
    await userEvent.tab();
    expect(campo()).toHaveValue('11.222.333/0001-81');
  });

  it('CNPJ incompleto ou com "@" fica como foi digitado ao sair do campo', async () => {
    abrir();
    await userEvent.type(campo(), '1122233');
    await userEvent.tab();
    expect(campo()).toHaveValue('1122233');
  });

  it('colar um CNPJ com pontos e barra funciona e envia só letras maiúsculas e números', async () => {
    login.mockResolvedValueOnce({ tipo: 'cliente' });
    abrir();
    await userEvent.click(campo());
    await userEvent.paste('11.222.333/0001-81');
    await userEvent.type(screen.getByLabelText(/^Senha/), SENHA);
    await userEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(login).toHaveBeenCalledWith('11222333000181', SENHA);
  });

  it('com "@" envia o e-mail como está (sem espaços nas pontas)', async () => {
    login.mockResolvedValueOnce({ tipo: 'equipe' });
    abrir();
    await userEvent.type(campo(), ' equipe.teste@exemplo.com ');
    await userEvent.type(screen.getByLabelText(/^Senha/), SENHA);
    await userEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(login).toHaveBeenCalledWith('equipe.teste@exemplo.com', SENHA);
  });

  it('credencial errada mostra a mensagem genérica, sem dizer o que estava errado', async () => {
    login.mockRejectedValueOnce(new ApiError(401, 'Senha incorreta para este usuário.', 'CREDENCIAIS_INVALIDAS'));
    abrir();
    await userEvent.type(campo(), '11222333000181');
    await userEvent.type(screen.getByLabelText(/^Senha/), SENHA);
    await userEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(await screen.findByText('CNPJ ou senha incorretos.')).toBeInTheDocument();
    expect(screen.queryByText(/Senha incorreta para este usuário/)).not.toBeInTheDocument();
  });

  it('429 mostra o aviso de muitas tentativas', async () => {
    login.mockRejectedValueOnce(new ApiError(429, 'Too many', 'MUITAS_TENTATIVAS'));
    abrir();
    await userEvent.type(campo(), '11222333000181');
    await userEvent.type(screen.getByLabelText(/^Senha/), SENHA);
    await userEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(await screen.findByText('Muitas tentativas de login. Aguarde alguns minutos e tente de novo.')).toBeInTheDocument();
  });
});

describe('Login: regras do identificador', () => {
  it('formata só CNPJ válido (inclusive alfanumérico) e nunca mexe em e-mail', () => {
    expect(formatarIdentificadorAoSair('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatarIdentificadorAoSair('12abc34501de35')).toBe('12.ABC.345/01DE-35');
    expect(formatarIdentificadorAoSair('11222333000182')).toBe('11222333000182');
    expect(formatarIdentificadorAoSair('a.b@c.com')).toBe('a.b@c.com');
  });

  it('para a API: sem "@" só [0-9A-Z]; com "@" o texto sem espaços nas pontas', () => {
    expect(identificadorParaApi('12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(identificadorParaApi('  x@y.com ')).toBe('x@y.com');
  });
});

describe('Login: "Esqueci a senha" pede o CNPJ e avisa a equipe', () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it('abre o pedido, valida o CNPJ e não chama a API com um CNPJ inválido', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Peça uma nova senha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pedir nova senha' }));
    expect(screen.getByText('Informe o CNPJ da sua empresa.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/^CNPJ da empresa/), '11222333000182');
    await userEvent.click(screen.getByRole('button', { name: 'Pedir nova senha' }));
    expect(screen.getByText('Informe um CNPJ válido.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('com CNPJ válido envia o pedido (só dígitos) e mostra a resposta padrão com o WhatsApp como alternativa', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ mensagem: MENSAGEM });
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Peça uma nova senha' }));
    await userEvent.type(screen.getByLabelText(/^CNPJ da empresa/), '11222333000181');
    await userEvent.click(screen.getByRole('button', { name: 'Pedir nova senha' }));

    expect(await screen.findByText(MENSAGEM)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/auth/redefinicao-senha/solicitar', { documento: '11222333000181' });
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5519982224290\?text=/);
  });

  it('mostra a mensagem da API quando há limite de pedidos', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new ApiError(429, 'Muitos pedidos de nova senha. Tente novamente mais tarde.', 'MUITAS_TENTATIVAS'));
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Peça uma nova senha' }));
    await userEvent.type(screen.getByLabelText(/^CNPJ da empresa/), '11222333000181');
    await userEvent.click(screen.getByRole('button', { name: 'Pedir nova senha' }));
    expect(await screen.findByText('Muitos pedidos de nova senha. Tente novamente mais tarde.')).toBeInTheDocument();
  });

  it('Cancelar fecha o pedido sem chamar a API', async () => {
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Peça uma nova senha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: 'Peça uma nova senha' })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});
