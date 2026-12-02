import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../../context/AuthContext', () => ({ useUsuarioOpcional: () => undefined, useAuth: () => ({ user: { nome: 'Ana', pode_gerenciar_equipe: false }, logout: vi.fn() }) }));
vi.mock('../../components/ThemeToggle', () => ({ default: () => null }));

import { api } from '../../api/client';
import AvisosBell from '../../components/manager/AvisosBell';
import ManagerLayout from './ManagerLayout';
import PickList from './PickList';
import PrintOrder from './PrintOrder';

const AVISOS = {
  total: 4,
  avisos: [
    { tipo: 'estoque_baixo', quantidade: 13, titulo: 'Estoque baixo', detalhe: '13 produtos estão no estoque mínimo ou abaixo dele.', rota: '/gestor/produtos?atencao=repor' },
    { tipo: 'pedido_parado', quantidade: 2, titulo: 'Pedidos parados', detalhe: '2 pedidos sem andar há mais de 48 h', rota: '/gestor/pedidos?parado=true' },
    { tipo: 'novos_cadastros', quantidade: 1, titulo: 'Novos cadastros', detalhe: '1 cliente nos últimos 7 dias', rota: '/gestor/clientes?novos=7' },
    { tipo: 'redefinicao_senha', quantidade: 1, titulo: 'Pedidos de nova senha', detalhe: '1 cliente esperando o link', rota: '/gestor/clientes' },
  ],
};

describe('Central de avisos do gestor (sino)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => {
      if (path === '/painel/contadores') return { pedidos_pendentes: 0, estoque_baixo: 13, clientes_novos_7_dias: 1, avisos_total: 4, pedidos_parados: 2 };
      if (path === '/painel/avisos') return AVISOS;
      return {};
    });
  });

  // O sino sozinho (a navegação do data router não roda no jsdom); o total vem do ManagerLayout no teste seguinte.
  const abrir = (total = 4) => render(
    <MemoryRouter initialEntries={['/gestor']}>
      <AvisosBell total={total} idUsuario={1} />
      <Routes>
        <Route path="/gestor" element={<p>Início do painel</p>} />
        <Route path="/gestor/pedidos" element={<p>Tela de pedidos</p>} />
      </Routes>
    </MemoryRouter>,
  );

  it('no cabeçalho do gestor, o sino mostra avisos_total (quantidade de avisos) de /painel/contadores', async () => {
    render(<RouterProvider router={createMemoryRouter([{ path: '/gestor', element: <ManagerLayout /> }], { initialEntries: ['/gestor'] })} />);
    const cabecalho = await screen.findByRole('banner', { name: 'Área do gestor' });
    expect(await within(cabecalho).findByRole('button', { name: 'Avisos: 4 avisos' })).toBeInTheDocument();
  });

  it('selo com o número de avisos e dica "4 avisos"; a lista só é buscada ao abrir', async () => {
    abrir();
    const sino = await screen.findByRole('button', { name: 'Avisos: 4 avisos' });
    expect(sino).toHaveAttribute('title', '4 avisos');
    expect(within(sino).getByText('4')).toHaveAttribute('title', '4 avisos');
    expect(api.get).not.toHaveBeenCalledWith('/painel/avisos');
    await userEvent.click(sino);
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    expect(await within(painel).findByText('13 produtos para repor estoque')).toBeInTheDocument();
    expect(within(painel).getByText('2 pedidos parados')).toBeInTheDocument();
    expect(within(painel).getByText('1 pedido de nova senha')).toBeInTheDocument();
    expect(within(painel).getByText('2 pedidos sem andar há mais de 48 h')).toBeInTheDocument();
  });

  it('cada linha leva para a lista que ela conta e o painel fecha (pedidos de senha abrem direto o chip)', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 4 avisos' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    const links = await within(painel).findAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/gestor/produtos?atencao=repor', '/gestor/pedidos?parado=true', '/gestor/clientes?novos=7', '/gestor/clientes?senha=pendente',
    ]);
    await userEvent.click(within(painel).getByText('2 pedidos parados'));
    expect(await screen.findByText('Tela de pedidos')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Avisos' })).not.toBeInTheDocument();
  });

  it('linhas resolvidas (quantidade 0) somem; sem avisos o selo não aparece', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => (path === '/painel/avisos'
      ? { total: 1, avisos: [{ ...AVISOS.avisos[0] }, { ...AVISOS.avisos[1], quantidade: 0 }] } : {}));
    abrir(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 1 aviso' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    expect(await within(painel).findAllByRole('link')).toHaveLength(1);
    render(<MemoryRouter><AvisosBell total={0} /></MemoryRouter>);
    const vazio = screen.getByRole('button', { name: 'Avisos: nenhum' });
    expect(vazio.querySelector('[role="img"]')).toBeNull();
  });

  it('"Marcar como vistos" esconde o selo até surgir um aviso novo', async () => {
    const { unmount } = abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 4 avisos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como vistos' }));
    const sino = screen.getByRole('button', { name: 'Avisos: 4 avisos (já vistos)' });
    expect(sino.querySelector('[role="img"]')).toBeNull();
    unmount();
    // Recarregou: continua escondido com os mesmos avisos.
    abrir();
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/painel/avisos'));
    expect(await screen.findByRole('button', { name: 'Avisos: 4 avisos (já vistos)' })).toBeInTheDocument();
  });

  it('depois de "Marcar como vistos", um aviso que cresce faz o selo voltar', async () => {
    localStorage.setItem('mantiqueira:avisos-vistos:1', JSON.stringify({ estoque_baixo: 10, pedido_parado: 2, novos_cadastros: 1, redefinicao_senha: 1 }));
    abrir();
    const sino = await screen.findByRole('button', { name: 'Avisos: 4 avisos' });
    await vi.waitFor(() => expect(within(sino).getByText('4')).toBeInTheDocument());
  });

  it('trata os tipos novos (sem foto, sem categoria, mapa pendente, importação aguardando) com número e motivo', async () => {
    const NOVOS = {
      total: 4,
      avisos: [
        { tipo: 'produto_sem_foto', quantidade: 73, titulo: 'Produtos sem foto', detalhe: '73 produtos ativos sem foto', rota: '/gestor/produtos?atencao=sem_foto' },
        { tipo: 'produto_sem_categoria', quantidade: 3, titulo: 'Produtos sem categoria', detalhe: '3 produtos sem categoria', rota: '/gestor/produtos?atencao=sem_categoria' },
        { tipo: 'mapa_pendente', quantidade: 2, titulo: 'Mapas do ERP pendentes', detalhe: '2 categorias do ERP sem mapeamento.', rota: '/gestor/importacao?aba=mapas' },
        { tipo: 'importacao_aguardando', quantidade: 1, titulo: 'Importação aguardando', detalhe: 'Uma prévia ainda não foi confirmada', rota: '/gestor/importacao' },
      ],
    };
    vi.mocked(api.get).mockImplementation(async (path: string) => (path === '/painel/avisos' ? NOVOS : {}));
    abrir(4);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 4 avisos' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    const links = await within(painel).findAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(NOVOS.avisos.map((a) => a.rota));
    expect(within(painel).getByText('73 produtos sem foto')).toBeInTheDocument();
    expect(within(painel).getByText('2 traduções pendentes do sistema da empresa')).toBeInTheDocument();
    // "ERP" não aparece mais para a equipe.
    expect(within(painel).getByText('2 categorias do sistema da empresa sem mapeamento.')).toBeInTheDocument();
    expect(links.every((l) => l.querySelector('svg'))).toBe(true);
  });

  it('contas e contatos de exemplo aparecem no sino com número, motivo e destino (equipe e configurações)', async () => {
    const EXEMPLO = {
      total: 2,
      avisos: [
        { tipo: 'contas_exemplo', quantidade: 3, titulo: 'Contas de exemplo', detalhe: 'Contas criadas na instalação ainda ativas.', rota: '/gestor/equipe' },
        { tipo: 'contatos_exemplo', quantidade: 2, titulo: 'Contatos de exemplo', detalhe: 'Telefone e e-mail do site ainda são de exemplo.', rota: '/gestor/configuracoes' },
      ],
    };
    vi.mocked(api.get).mockImplementation(async (path: string) => (path === '/painel/avisos' ? EXEMPLO : {}));
    abrir(2);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 2 avisos' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    expect(await within(painel).findByText('3 contas de exemplo na equipe')).toBeInTheDocument();
    expect(within(painel).getByText('2 contatos de exemplo nas configurações')).toBeInTheDocument();
    expect(within(painel).getByText('Telefone e e-mail do site ainda são de exemplo.')).toBeInTheDocument();
    expect(within(painel).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/gestor/equipe', '/gestor/configuracoes']);
    expect(within(painel).getAllByRole('link').every((l) => l.querySelector('svg'))).toBe(true);
  });

  it('aviso sem número (quantidade ausente) aparece com o título curto, sem "0"', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => (path === '/painel/avisos'
      ? { total: 1, avisos: [{ tipo: 'contatos_exemplo', titulo: 'Contatos de exemplo', detalhe: 'Revise os contatos.', rota: '/gestor/configuracoes' }] } : {}));
    abrir(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 1 aviso' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    expect(await within(painel).findByText('Contatos de exemplo nas configurações')).toBeInTheDocument();
    expect(within(painel).queryByText(/\b0\b/)).not.toBeInTheDocument();
  });

  it('tipo desconhecido: mostra o texto do back, link neutro para o Painel e não quebra o resto da lista', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => (path === '/painel/avisos'
      ? { total: 2, avisos: [
        { tipo: 'tipo_que_o_front_nao_conhece', quantidade: 5, titulo: 'Revisar algo novo', rota: 'https://exemplo.invalido/fora' },
        AVISOS.avisos[1],
      ] } : {}));
    abrir(2);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 2 avisos' }));
    const painel = await screen.findByRole('dialog', { name: 'Avisos' });
    const desconhecido = await within(painel).findByRole('link', { name: /Revisar algo novo/ });
    expect(desconhecido).toHaveAttribute('href', '/gestor');
    expect(desconhecido.querySelector('svg')).not.toBeNull(); // ícone genérico
    expect(within(painel).getByRole('link', { name: /2 pedidos parados/ })).toHaveAttribute('href', '/gestor/pedidos?parado=true');
    // "Marcar como vistos" também funciona com o tipo desconhecido.
    await userEvent.click(within(painel).getByRole('button', { name: 'Marcar como vistos' }));
    expect(screen.getByRole('button', { name: 'Avisos: 2 avisos (já vistos)' })).toBeInTheDocument();
  });

  it('se a lista falhar, mostra o erro com "Tentar de novo"', async () => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/painel/avisos') throw new Error('falhou');
      return { avisos_total: 1 };
    });
    abrir(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos: 1 aviso' }));
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});

describe('Lista de separação', () => {
  const LISTA = {
    gerado_em: '2026-12-01T12:00:00.000Z',
    total_pedidos: 2,
    itens: [
      { sku: 'FR-G', nome: 'Fralda G', marca: 'Huggies', quantidade_total: 36, multiplo_venda: 12, pedidos: [{ id_pedido: 10, quantidade: 24 }, { id_pedido: 11, quantidade: 12 }] },
    ],
    pedidos: [
      { id_pedido: 10, cliente: 'Mercado A', data_entrega_desejada: '2026-12-04', observacao: 'Entregar cedo' },
      { id_pedido: 11, cliente: 'Farmácia B', data_entrega_desejada: null, observacao: null },
    ],
  };

  beforeEach(() => {
    vi.mocked(api.get).mockReset().mockResolvedValue(LISTA);
  });

  const abrir = () => render(<MemoryRouter><PickList /></MemoryRouter>);

  it('começa com "Aguardando Separação" e mostra total por item e de quais pedidos vem', async () => {
    abrir();
    expect(api.get).toHaveBeenCalledWith('/pedidos/lista-separacao', { status: 'Aguardando Separação' });
    expect(await screen.findByText('Fralda G')).toBeInTheDocument();
    expect(screen.getByText('36')).toBeInTheDocument();
    expect(screen.getByText(/#10 \(24\), #11 \(12\)/)).toBeInTheDocument();
    expect(screen.getByText('Entregar cedo')).toBeInTheDocument();
    expect(screen.getAllByText(/Separado por:/).length).toBeGreaterThan(0);
  });

  it('o seletor de status junta Aguardando e Em Separação', async () => {
    abrir();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Em Separação' }));
    await vi.waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/pedidos/lista-separacao', { status: 'Aguardando Separação,Em Separação' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Aguardando Separação' }));
    await vi.waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/pedidos/lista-separacao', { status: 'Em Separação' }));
  });

  it('o botão imprime pelo navegador', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Imprimir ou salvar em PDF' }));
    expect(print).toHaveBeenCalled();
  });
});

describe('Impressão do pedido', () => {
  it('mostra número, cliente (nome, CNPJ, telefone), endereço, data desejada, observação e itens, e chama window.print()', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.mocked(api.get).mockReset().mockResolvedValue({
      pedido: {
        id_pedido: 42, status: 'Aguardando Separação', data_pedido: '2026-12-01T12:00:00.000Z', data_entrega_desejada: '2026-12-04',
        data_entrega: null, observacao: 'Portão azul', motivo_cancelamento: null, total_itens: 24,
        endereco_entrega: { cep: '13870-000', logradouro: 'Rua A', numero: '10', complemento: null, bairro: 'Centro', cidade: 'São João', estado: 'SP', referencia: null, principal: true },
        itens: [{ id_produto: 1, sku: 'FR-G', codigo_barras: '7896007554560', nome: 'Fralda G', imagem_url: null, quantidade: 24 }],
        cliente: { id_usuario: 3, nome: 'Ana', razao_social: 'Mercado A', nome_exibicao: 'Mercado A', cnpj: '11.222.333/0001-81', email: 'a@b.c', telefone: '19999990000' },
      },
    });
    render(
      <MemoryRouter initialEntries={['/gestor/pedidos/42/imprimir']}>
        <Routes><Route path="/gestor/pedidos/:id/imprimir" element={<PrintOrder />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Pedido #42' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/pedidos/42');
    expect(screen.getByText('Mercado A')).toBeInTheDocument();
    expect(screen.getByText('CNPJ: 11.222.333/0001-81')).toBeInTheDocument();
    expect(screen.getByText('Telefone: (19) 99999-0000')).toBeInTheDocument();
    expect(screen.getByText('Portão azul')).toBeInTheDocument();
    expect(screen.getByText('04/12/2026')).toBeInTheDocument();
    expect(screen.getByText(/^FR-G/)).toBeInTheDocument();
    expect(screen.getByText('EAN 7896007554560')).toBeInTheDocument(); // código de barras na folha
    expect(screen.getByText(/Separado por:/)).toBeInTheDocument();
    await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
  });
});
