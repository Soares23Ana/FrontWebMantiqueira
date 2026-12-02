import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import { ToastProvider } from '../../context/ToastContext';
import Taxonomies from '../../pages/manager/Taxonomies';
import { useExclusao } from './ConfirmarExclusao';

// Sem simular o cliente de API: só o fetch, com respostas no formato do back. E dentro do StrictMode, como no app
// (src/main.tsx): foi ele que deixava a janela presa em "Excluindo…" (o componente montava, desmontava e montava de novo).

type Resposta = { status: number; corpo?: unknown };
let respostaDelete: Resposta;
const chamadas: { metodo: string; caminho: string; corpo: unknown }[] = [];

const responder = ({ status, corpo }: Resposta) => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' } });

let categorias: { id_categoria: number; nome: string; slug: string; ativo: boolean; total_produtos: number; id_pai: number | null }[];

beforeEach(() => {
  chamadas.length = 0;
  categorias = [
    { id_categoria: 6, nome: 'Bebidas', slug: 'bebidas', ativo: true, total_produtos: 0, id_pai: null },
    { id_categoria: 7, nome: 'Higiene', slug: 'higiene', ativo: true, total_produtos: 4, id_pai: null },
  ];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://localhost');
    const caminho = u.pathname.replace('/api/v1', '');
    const metodo = init?.method ?? 'GET';
    chamadas.push({ metodo, caminho, corpo: init?.body ? JSON.parse(String(init.body)) : null });
    if (metodo === 'DELETE') {
      const r = responder(respostaDelete);
      if (respostaDelete.status < 300) categorias = categorias.filter((c) => `/categorias/${c.id_categoria}` !== caminho);
      return r;
    }
    if (caminho === '/categorias') return responder({ status: 200, corpo: { categorias } });
    if (caminho === '/marcas') return responder({ status: 200, corpo: { marcas: [] } });
    return responder({ status: 200, corpo: {} });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const janela = () => screen.getByRole('dialog', { name: 'Digite a sua senha para excluir' });
const confirmar = async (senha: string) => {
  await userEvent.type(within(janela()).getByLabelText(/Sua senha/), senha);
  await userEvent.click(within(janela()).getByRole('button', { name: 'Excluir' }));
};

describe('Exclusão com senha e respostas reais do back (StrictMode, fetch simulado)', () => {
  const abrirCategorias = async () => {
    render(<StrictMode><ToastProvider><Taxonomies /></ToastProvider></StrictMode>);
    await screen.findByText('Bebidas');
    await userEvent.click(screen.getByRole('button', { name: 'Excluir Bebidas' }));
  };

  it('senha certa (200 com corpo JSON): fecha a janela, avisa e atualiza a lista de categorias', async () => {
    respostaDelete = { status: 200, corpo: { mensagem: 'Categoria excluída.' } };
    await abrirCategorias();
    await confirmar('certa');
    expect(chamadas.find((c) => c.metodo === 'DELETE')).toEqual({ metodo: 'DELETE', caminho: '/categorias/6', corpo: { senha_confirmacao: 'certa' } });
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('“Bebidas” excluído.')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText('Bebidas')).not.toBeInTheDocument());
    expect(screen.getByText('Higiene')).toBeInTheDocument();
  });

  it('senha errada (401 SENHA_CONFIRMACAO_INVALIDA): a janela fica, volta "Excluir", mostra a mensagem e limpa o campo; a sessão não cai', async () => {
    respostaDelete = { status: 401, corpo: { sucesso: false, mensagem: 'Senha incorreta. A exclusão não foi feita.', codigo: 'SENHA_CONFIRMACAO_INVALIDA' } };
    localStorage.setItem('mantiqueira.token', 'tok');
    await abrirCategorias();
    await confirmar('errada');
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Senha incorreta. Confira e digite de novo.');
    expect(within(janela()).getByRole('button', { name: 'Excluir' })).toBeEnabled();
    expect(within(janela()).getByLabelText(/Sua senha/)).toHaveValue('');
    expect(localStorage.getItem('mantiqueira.token')).toBe('tok');
    expect(screen.getByText('Bebidas')).toBeInTheDocument();
    localStorage.removeItem('mantiqueira.token');
  });
});

function Harness({ caminho }: { caminho: string }) {
  const exc = useExclusao();
  return (
    <>
      <button type="button" onClick={() => exc.pedir({ alvo: 'Item', excluir: (corpo) => api.del(caminho, corpo), sucesso: 'Excluído com sucesso.' })}>Abrir</button>
      {exc.janela}
    </>
  );
}

describe('Janela de exclusão com cada formato de resposta do back (StrictMode, fetch simulado)', () => {
  const abrir = async () => {
    render(<StrictMode><ToastProvider><Harness caminho="/campanhas/3" /></ToastProvider></StrictMode>);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
  };

  for (const [nome, resposta] of [
    ['200 com corpo JSON', { status: 200, corpo: { mensagem: 'Excluído.' } }],
    ['200 sem corpo', { status: 200 }],
    ['204 sem corpo (mapas)', { status: 204 }],
  ] as [string, Resposta][]) {
    it(`${nome}: fecha a janela e mostra o aviso de sucesso`, async () => {
      respostaDelete = resposta;
      await abrir();
      await confirmar('certa');
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(await screen.findByText('Excluído com sucesso.')).toBeInTheDocument();
    });
  }

  for (const [nome, resposta, mensagem] of [
    ['403 SEM_PERMISSAO_EXCLUIR', { status: 403, corpo: { sucesso: false, mensagem: 'Você não tem permissão para excluir.', codigo: 'SEM_PERMISSAO_EXCLUIR' } }, 'Você não tem permissão para excluir. Peça a quem gerencia a equipe.'],
    ['409 PRODUTO_TEM_PEDIDOS', { status: 409, corpo: { sucesso: false, mensagem: 'Este produto tem pedidos, use desativar.', codigo: 'PRODUTO_TEM_PEDIDOS' } }, 'Este produto tem pedidos, use desativar.'],
    ['429 MUITAS_TENTATIVAS', { status: 429, corpo: { sucesso: false, mensagem: 'Muitas tentativas com a senha errada. Tente novamente em alguns minutos.', codigo: 'MUITAS_TENTATIVAS' } }, 'Muitas tentativas com a senha errada. Tente novamente em alguns minutos.'],
    ['401 sem corpo', { status: 401 }, 'Senha incorreta. Confira e digite de novo.'],
  ] as [string, Resposta, string][]) {
    it(`${nome}: mensagem clara, janela aberta e botão "Excluir" de volta`, async () => {
      respostaDelete = resposta;
      await abrir();
      await confirmar('x');
      expect(await within(janela()).findByRole('alert')).toHaveTextContent(mensagem);
      expect(within(janela()).getByRole('button', { name: 'Excluir' })).toBeEnabled();
    });
  }
});
