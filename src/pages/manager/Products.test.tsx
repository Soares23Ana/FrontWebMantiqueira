import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./ManagerLayout', () => ({ useManager: () => ({ refreshCounters: vi.fn() }) }));
vi.mock('../../utils/csv', () => ({ downloadCsv: vi.fn() }));
vi.mock('./Taxonomies', () => ({ default: () => <p>Tela de categorias e marcas</p> }));

import { downloadCsv } from '../../utils/csv';
import Products from './Products';
import { confirmarComSenha, SENHA_TESTE } from '../../test/exclusao';

const BEBIDAS = { id_categoria: 1, nome: 'Bebidas', slug: 'bebidas' };

// Estoque mínimo 5 e múltiplo 1 em todos: estoque 0 = indisponível; 1 a 5 = últimas unidades; mais de 5 = disponível.
function produto(id: number, sku: string, nome: string, imagem: string | null, ativo = true, estoque = 10, categoria: typeof BEBIDAS | null = null) {
  return {
    id_produto: id, sku, nome, descricao: null, destaques: [], imagem_url: imagem, ativo, estoque, estoque_minimo: 5,
    multiplo_venda: 1, disponibilidade: 'disponivel', categoria, subcategoria: null, marca: { id_marca: 1, nome: 'Marca X' },
  };
}

const TODOS = [
  produto(1, 'SKU-A', 'Produto Com Foto A', '/img/a.webp', true, 10, BEBIDAS),
  produto(2, 'SKU-B', 'Produto Sem Foto B', null),
  produto(3, 'SKU-C', 'Produto Sem Foto C Inativo', null, false),
  produto(4, 'SKU-D', 'Produto Com Foto D', '/img/d.webp', true, 10, BEBIDAS),
  produto(5, 'SKU-E', 'Produto Estoque Baixo E', '/img/e.webp', true, 5), // igual ao mínimo: conta
  produto(6, 'SKU-F', 'Produto Zerado F', '/img/f.webp', true, 0), // abaixo do mínimo: conta
  produto(7, 'SKU-G', 'Produto Inativo Baixo G', '/img/g.webp', false, 1), // inativo: NÃO conta
];
const SEM_ALERTAS = [produto(1, 'SKU-A', 'Produto Com Foto A', '/img/a.webp', true, 10, BEBIDAS), produto(4, 'SKU-D', 'Produto Com Foto D', '/img/d.webp', true, 10, BEBIDAS)];

const faixa = (p: ReturnType<typeof produto>) => (p.estoque < 1 ? 'indisponivel' : p.estoque <= p.estoque_minimo ? 'ultimas_unidades' : 'disponivel');

// A API de mentira responde pelo endereço e aplica os filtros do servidor, como o back de verdade.
function falarComApi(produtos = TODOS) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(url, 'http://localhost');
    const q = u.searchParams;
    const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200 });
    if (u.pathname.endsWith('/produtos/sem-foto')) {
      const sem = produtos.filter((p) => !p.imagem_url);
      return json({ produtos: sem.map((p) => ({ id_produto: p.id_produto, sku: p.sku, codigo_barras: p.id_produto === 2 ? '7896007554560' : null, nome: p.nome, marca: p.marca?.nome ?? null, categoria: p.categoria?.nome ?? null, ativo: p.ativo })), paginacao: { total: sem.length, pagina: 1, limite: 100, total_paginas: 1 } });
    }
    if (u.pathname.endsWith('/produtos')) {
      const incluirInativos = q.get('incluir_inativos') === 'true';
      const busca = (q.get('busca') ?? '').toLowerCase();
      const visiveis = produtos
        .filter((p) => incluirInativos || p.ativo)
        .filter((p) => !busca || p.nome.toLowerCase().includes(busca))
        .filter((p) => !q.get('categoria') || p.categoria?.slug === q.get('categoria'))
        .filter((p) => !q.get('disponibilidade') || faixa(p) === q.get('disponibilidade'))
        .filter((p) => q.get('sem_foto') !== 'true' || !p.imagem_url)
        .filter((p) => q.get('sem_categoria') !== 'true' || !p.categoria);
      const limite = Number(q.get('limite') ?? 10);
      return json({ produtos: visiveis.slice(0, limite), paginacao: { total: visiveis.length, pagina: 1, limite, total_paginas: Math.max(1, Math.ceil(visiveis.length / limite)) } });
    }
    if (u.pathname.endsWith('/categorias')) return json({ categorias: [BEBIDAS] });
    if (u.pathname.endsWith('/marcas')) return json({ marcas: [] });
    return json({});
  }));
}

function abrir() {
  return render(<MemoryRouter><Products /></MemoryRouter>);
}

const chip = (nome: RegExp) => screen.findByRole('radio', { name: nome });
// Abre o popover "Filtros", deixa o teste mexer nos campos e clica em "Aplicar".
async function nosFiltros(mexer: (painel: HTMLElement) => Promise<void>) {
  await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  const painel = await screen.findByRole('dialog', { name: 'Filtros' });
  await mexer(painel);
  await userEvent.click(within(painel).getByRole('button', { name: 'Aplicar' }));
}
function MostraUrl() {
  const { search } = useLocation();
  return <span data-testid="url">{search}</span>;
}
const total = (texto: string) => vi.waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(texto));
const nomesNaTabela = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);

describe('Produtos: cabeçalho, abas e barra de ferramentas', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mostra Exportar, Fotos em lote e Novo produto, e não tem mais o subtítulo', async () => {
    falarComApi();
    abrir();
    expect(await screen.findByRole('button', { name: 'Novo produto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fotos em lote' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Produtos' })).toBeInTheDocument();
    expect(screen.queryByText(/Catálogo, estoque, imagens/)).not.toBeInTheDocument();
  });

  it('as abas são sublinhadas (tablist) e a ativa tem aria-selected; setas e clique trocam de aba', async () => {
    falarComApi();
    abrir();
    const produtos = await screen.findByRole('tab', { name: 'Produtos' });
    const taxonomias = screen.getByRole('tab', { name: 'Categorias e marcas' });
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(produtos).toHaveAttribute('aria-selected', 'true');
    expect(taxonomias).toHaveAttribute('aria-selected', 'false');

    produtos.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(await screen.findByText('Tela de categorias e marcas')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Categorias e marcas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Produtos' })).toHaveAttribute('aria-selected', 'false');

    await userEvent.click(screen.getByRole('tab', { name: 'Produtos' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('o Estoque fica no popover "Filtros" e filtra como antes (Disponível, Últimas unidades, Indisponível) só ao aplicar', async () => {
    falarComApi();
    abrir();
    await total('7 produtos');
    expect(screen.queryByRole('combobox', { name: 'Estoque' })).not.toBeInTheDocument(); // fora da barra
    await nosFiltros(async (painel) => {
      const seletor = within(painel).getByRole('combobox', { name: 'Estoque' });
      expect(within(seletor).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todos os estoques', 'Disponível', 'Últimas unidades', 'Indisponível']);
      await userEvent.selectOptions(seletor, 'Disponível');
      expect(screen.getByRole('status')).toHaveTextContent('7 produtos'); // rascunho: ainda não aplicou
    });
    await total('4 de 7 produtos');
    expect(nomesNaTabela().join()).not.toContain('Zerado');

    await nosFiltros((p) => userEvent.selectOptions(within(p).getByRole('combobox', { name: 'Estoque' }), 'Indisponível'));
    await total('1 de 7 produtos');
    expect(nomesNaTabela()[0]).toContain('Produto Zerado F');

    await nosFiltros((p) => userEvent.selectOptions(within(p).getByRole('combobox', { name: 'Estoque' }), 'Últimas unidades'));
    await total('2 de 7 produtos'); // regra do selo do menu: ativo e estoque <= mínimo (inclui o zerado, exclui o inativo)
    expect(nomesNaTabela().join()).toContain('Produto Estoque Baixo E');
    expect(nomesNaTabela().join()).not.toContain('Inativo Baixo G');
    expect(await chip(/^Repor estoque/)).toHaveAttribute('aria-checked', 'true'); // mesmo filtro do chip

    await nosFiltros((p) => userEvent.selectOptions(within(p).getByRole('combobox', { name: 'Estoque' }), 'Todos os estoques'));
    await total('7 produtos');
  });

  it('a chave "Mostrar inativos" tem o mesmo texto na tela e no aria-label, não quebra linha e esconde os inativos ao desligar', async () => {
    falarComApi();
    abrir();
    await total('7 produtos · 2 inativos');
    await nosFiltros(async (painel) => {
      const chave = within(painel).getByRole('switch', { name: 'Mostrar inativos' });
      const rotulo = within(painel).getByText('Mostrar inativos', { selector: 'label' });
      expect(rotulo).toHaveClass('whitespace-nowrap', 'shrink-0');
      expect(chave).toBeChecked();
      await userEvent.click(chave);
    });
    await total('5 de 7 produtos · 2 inativos'); // o texto "X inativos" do total continua
    expect(nomesNaTabela().join()).not.toContain('Inativo');
  });

  it('a busca e a categoria continuam filtrando', async () => {
    falarComApi();
    abrir();
    await total('7 produtos');
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Buscar por nome, SKU ou código de barras');
    await userEvent.type(screen.getByRole('searchbox'), 'Zerado');
    await total('1 de 7 produtos');
    expect(nomesNaTabela()[0]).toContain('Produto Zerado F');

    await userEvent.clear(screen.getByRole('searchbox'));
    await total('7 produtos');
    await nosFiltros(async (painel) => {
      await within(painel).findByRole('option', { name: 'Bebidas' });
      await userEvent.selectOptions(within(painel).getByRole('combobox', { name: 'Categoria' }), 'Bebidas');
    });
    await total('2 de 7 produtos');
    expect(nomesNaTabela().join()).toContain('Produto Com Foto A');
  });

  it('o total mostra "N de M produtos" e os inativos, e muda com os filtros', async () => {
    falarComApi();
    abrir();
    await total('7 produtos · 2 inativos');
    await userEvent.click(await chip(/^Repor estoque/));
    await total('2 de 7 produtos · 2 inativos');
    await userEvent.click(screen.getByRole('radio', { name: /^Repor estoque/ }));
    await total('7 produtos');
  });

  it('o botão "Filtros" mostra quantos filtros estão ligados; cada um vira uma etiqueta removível e "Limpar filtros" tira tudo', async () => {
    falarComApi();
    abrir();
    await total('7 produtos');
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    await nosFiltros(async (painel) => {
      await within(painel).findByRole('option', { name: 'Bebidas' });
      await userEvent.selectOptions(within(painel).getByRole('combobox', { name: 'Categoria' }), 'Bebidas');
      await userEvent.selectOptions(within(painel).getByRole('combobox', { name: 'Estoque' }), 'Disponível');
      await userEvent.click(within(painel).getByRole('switch', { name: 'Mostrar inativos' }));
    });
    expect(screen.getByRole('button', { name: 'Filtros (3 ligados)' })).toBeInTheDocument();
    const etiquetas = screen.getByRole('list', { name: 'Filtros ligados' });
    expect(within(etiquetas).getAllByRole('button').map((b) => b.textContent)).toEqual(['Categoria: Bebidas', 'Estoque: disponível', 'Oculta inativos']);
    await total('2 de 7 produtos');

    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Categoria: Bebidas' }));
    expect(await screen.findByRole('button', { name: 'Filtros (2 ligados)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(await screen.findByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Filtros ligados' })).not.toBeInTheDocument();
    await total('7 produtos');
  });

  it('"Limpar" no popover volta os filtros ao padrão; Esc fecha sem aplicar', async () => {
    falarComApi();
    render(<MemoryRouter initialEntries={['/gestor/produtos?disponibilidade=indisponivel']}><Products /></MemoryRouter>);
    await total('1 de 7 produtos');
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    await userEvent.selectOptions(within(await screen.findByRole('dialog', { name: 'Filtros' })).getByRole('combobox', { name: 'Estoque' }), 'Disponível');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).not.toBeInTheDocument();
    await total('1 de 7 produtos'); // não aplicou
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Filtros' })).getByRole('button', { name: 'Limpar' }));
    await total('7 produtos');
  });

  it('o estado dos filtros vai para a URL e volta dela', async () => {
    falarComApi();
    render(<MemoryRouter initialEntries={['/gestor/produtos?categoria=bebidas&inativos=nao&ordenar=recentes']}><Products /><MostraUrl /></MemoryRouter>);
    await total('2 de 7 produtos');
    expect(screen.getByRole('combobox', { name: 'Ordenar' })).toHaveValue('recentes');
    await userEvent.click(await chip(/^Sem foto/));
    await vi.waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?atencao=sem_foto&categoria=bebidas&inativos=nao&ordenar=recentes'));
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await vi.waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?ordenar=recentes'));
  });
});

describe('Produtos: chips de atenção', () => {
  beforeEach(() => {
    vi.mocked(downloadCsv).mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('"Repor estoque" usa a regra do selo, filtra e mostra o texto de ajuda sem depender de hover; clicar de novo remove', async () => {
    falarComApi();
    abrir();
    const botao = await chip(/^Repor estoque/);
    await vi.waitFor(() => expect(botao).toHaveTextContent('2')); // E (5 <= 5) e F (0); o G é inativo
    expect(botao).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: /^Todos/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('Mostrando produtos com estoque no mínimo ou abaixo')).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Mostrando produtos com estoque no mínimo ou abaixo')).toBeVisible();
    expect(nomesNaTabela()).toHaveLength(2);
    expect(nomesNaTabela().join()).toContain('Produto Zerado F');
    expect(nomesNaTabela().join()).not.toContain('Inativo Baixo G');
    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByRole('combobox', { name: 'Estoque' })).toHaveValue('Últimas unidades'); // mesmo filtro do seletor
    await userEvent.keyboard('{Escape}');

    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText('Mostrando produtos com estoque no mínimo ou abaixo')).not.toBeInTheDocument();
    expect(await screen.findByText('Produto Com Foto A')).toBeInTheDocument();
  });

  it('?atencao=repor (aviso "Estoque baixo" do sino) já abre com "Repor estoque" ligado', async () => {
    falarComApi();
    render(<MemoryRouter initialEntries={['/gestor/produtos?atencao=repor']}><Products /></MemoryRouter>);
    const botao = await chip(/^Repor estoque/);
    expect(botao).toHaveAttribute('aria-checked', 'true');
    await vi.waitFor(() => expect(nomesNaTabela()).toHaveLength(2));
    expect(nomesNaTabela().join()).toContain('Produto Zerado F');
  });

  it('os quatro chips formam um grupo de opção única; com contagem 0 o ponto colorido some', async () => {
    falarComApi(SEM_ALERTAS);
    abrir();
    await total('2 produtos');
    const grupo = screen.getByRole('radiogroup', { name: 'Atenção' });
    const opcoes = within(grupo).getAllByRole('radio');
    await vi.waitFor(() => expect(opcoes.map((o) => o.textContent)).toEqual(['Todos2', 'Repor estoque0', 'Sem foto0', 'Sem categoria0']));
    expect(opcoes.slice(1).every((o) => !o.querySelector('.rounded-full'))).toBe(true); // sem ponto
  });

  it('o grupo de chips anda pelas setas do teclado (uma opção por vez)', async () => {
    falarComApi();
    abrir();
    const todos = await chip(/^Todos/);
    await vi.waitFor(() => expect(screen.getByRole('radio', { name: /^Sem foto/ })).toHaveTextContent('2'));
    expect(screen.getByRole('radio', { name: /^Sem foto/ }).querySelector('.bg-red-600')).not.toBeNull(); // ponto quando N > 0
    expect(todos).toHaveAttribute('tabindex', '0');
    todos.focus();
    await userEvent.keyboard('{ArrowRight}');
    const repor = screen.getByRole('radio', { name: /^Repor estoque/ });
    expect(repor).toHaveAttribute('aria-checked', 'true');
    expect(repor).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: /^Sem foto/ })).toHaveAttribute('aria-checked', 'true');
    expect(repor).toHaveAttribute('aria-checked', 'false');
    await userEvent.keyboard('{Home}');
    expect(todos).toHaveAttribute('aria-checked', 'true');
  });

  it('"Sem foto" pede sem_foto=true à API, mostra a foto padrão com o selo e clicar de novo remove o filtro', async () => {
    falarComApi();
    abrir();
    const botao = await chip(/^Sem foto/);
    await vi.waitFor(() => expect(botao).toHaveTextContent('2'));
    expect(await screen.findByText('Produto Com Foto A')).toBeInTheDocument();

    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Mostrando produtos sem imagem')).toBeVisible();
    const tabela = screen.getByRole('table');
    expect(within(tabela).getByText('Produto Sem Foto B')).toBeInTheDocument();
    expect(within(tabela).getByText('Produto Sem Foto C Inativo')).toBeInTheDocument();
    expect(within(tabela).queryByText('Produto Com Foto A')).not.toBeInTheDocument();
    expect(within(tabela).getAllByText('Sem foto')).toHaveLength(2);
    expect(within(tabela).getAllByRole('presentation').every((img) => img.getAttribute('src') === '/img/sem-foto.svg')).toBe(true);
    const chamadas = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(chamadas.some((url) => url.includes('sem_foto=true') && url.includes('limite=10'))).toBe(true);

    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-checked', 'false');
    expect(await screen.findByText('Produto Com Foto A')).toBeInTheDocument();
  });

  it('Exportar > "Produtos sem foto" baixa o CSV de GET /produtos/sem-foto (SKU, código de barras, nome, marca, categoria, subcategoria) sem ativar o filtro', async () => {
    falarComApi();
    abrir();
    const filtro = await chip(/^Sem foto/);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    const menu = screen.getByRole('menu', { name: 'Exportar' });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Lista completa (filtros atuais)', 'Produtos sem foto', 'Produtos sem categoria']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Produtos sem foto' }));
    await vi.waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(filtro).toHaveAttribute('aria-checked', 'false');
    const [arquivo, cabecalho, linhas] = vi.mocked(downloadCsv).mock.calls[0];
    expect(arquivo).toBe('produtos-sem-foto.csv');
    expect(cabecalho).toEqual(['SKU', 'Código de barras', 'Nome', 'Marca', 'Categoria', 'Subcategoria']);
    expect(linhas).toEqual([
      ['SKU-B', '7896007554560', 'Produto Sem Foto B', 'Marca X', '', ''],
      ['SKU-C', '', 'Produto Sem Foto C Inativo', 'Marca X', '', ''],
    ]);
  });

  it('Exportar > "Produtos sem categoria" baixa o CSV do catálogo com sem_categoria=true', async () => {
    falarComApi();
    abrir();
    await total('7 produtos');
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Produtos sem categoria' }));
    await vi.waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
    const [arquivo, , linhas] = vi.mocked(downloadCsv).mock.calls[0];
    expect(arquivo).toBe('produtos-sem-categoria.csv');
    expect(linhas.map((l) => l[0])).toEqual(['SKU-B', 'SKU-C', 'SKU-E', 'SKU-F', 'SKU-G']);
  });

  it('"Sem categoria" mostra a contagem, pede sem_categoria=true e filtra', async () => {
    falarComApi();
    abrir();
    const botao = await chip(/^Sem categoria/);
    await vi.waitFor(() => expect(botao).toHaveTextContent('5')); // B, C, E, F e G (inclui inativos)
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Mostrando produtos sem categoria')).toBeVisible();
    await vi.waitFor(() => expect(nomesNaTabela().join()).not.toContain('Produto Com Foto A'));
    expect(nomesNaTabela().join()).toContain('Produto Sem Foto B');
  });

  it('?atencao=sem_foto e ?atencao=sem_categoria (avisos do sino e da importação) já abrem com o chip ligado', async () => {
    falarComApi();
    const { unmount } = render(<MemoryRouter initialEntries={['/gestor/produtos?atencao=sem_foto']}><Products /></MemoryRouter>);
    expect(await chip(/^Sem foto/)).toHaveAttribute('aria-checked', 'true');
    await vi.waitFor(() => expect(nomesNaTabela()).toHaveLength(2));
    unmount();
    render(<MemoryRouter initialEntries={['/gestor/produtos?atencao=sem_categoria']}><Products /></MemoryRouter>);
    expect(await chip(/^Sem categoria/)).toHaveAttribute('aria-checked', 'true');
    await vi.waitFor(() => expect(nomesNaTabela()).toHaveLength(5));
  });
});

describe('Produtos: dados do sistema da empresa no formulário', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mostra "Categoria no sistema da empresa" e "Fabricante no sistema da empresa" como texto informativo quando a API os envia', async () => {
    falarComApi([{ ...produto(1, 'SKU-A', 'Produto Com Foto A', '/img/a.webp', true, 10, BEBIDAS), categoria_erp: 'BEBIDAS EM GERAL', fabricante_erp: 'AMBEV SA' } as ReturnType<typeof produto>]);
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Com Foto A' }));
    const dados = within(screen.getByRole('dialog', { name: 'Editar produto' })).getByLabelText('Dados do sistema da empresa');
    expect(within(dados).getByText('Categoria no sistema da empresa').nextSibling).toHaveTextContent('BEBIDAS EM GERAL');
    expect(within(dados).getByText('Fabricante no sistema da empresa').nextSibling).toHaveTextContent('AMBEV SA');
    expect(within(dados).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('sem esses campos, o bloco não aparece', async () => {
    falarComApi();
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Com Foto A' }));
    expect(within(screen.getByRole('dialog', { name: 'Editar produto' })).queryByText('Categoria no sistema da empresa')).not.toBeInTheDocument();
  });
});

describe('Produtos: chave "Ativo" com a linha que fica', () => {
  it('desativar com o filtro só de ativos: a linha continua na lista, esmaecida e com "Inativo"', async () => {
    falarComApi();
    abrir();
    const nome = await screen.findByText('Produto Com Foto A');
    await userEvent.click(screen.getByRole('switch', { name: 'Ativar Produto Com Foto A' }));
    const linha = screen.getByText('Produto Com Foto A').closest('tr')!;
    expect(within(linha).getByRole('switch', { name: 'Ativar Produto Com Foto A' })).toHaveAttribute('aria-checked', 'false');
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([u, init]) => String(u).endsWith('/produtos/1') && init?.method === 'PATCH')).toBe(true));
    expect(nome.closest('tr')).toHaveClass('opacity-60');
    expect(within(linha).getByText('Inativo')).toBeInTheDocument();
  });
});

describe('Produtos: exclusão com senha', () => {
  afterEach(() => vi.unstubAllGlobals());
  const deletes = () => vi.mocked(fetch).mock.calls
    .filter(([, init]) => init?.method === 'DELETE')
    .map(([u, init]) => ({ caminho: new URL(String(u), 'http://localhost').pathname.replace('/api/v1', ''), corpo: JSON.parse(String(init?.body ?? 'null')) }));

  it('"Excluir definitivamente" some quando o back diz que não pode; "Ativo" (desativar) continua; pede a senha e manda o DELETE', async () => {
    falarComApi([TODOS[0], { ...TODOS[3], pode_excluir_definitivo: false } as ReturnType<typeof produto>]);
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Com Foto D' }));
    let janela = screen.getByRole('dialog', { name: 'Editar produto' });
    expect(within(janela).queryByRole('button', { name: /Excluir definitivamente/ })).not.toBeInTheDocument();
    expect(within(janela).getByRole('switch', { name: 'Produto ativo' })).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));

    await userEvent.click(screen.getByRole('button', { name: 'Editar Produto Com Foto A' }));
    janela = screen.getByRole('dialog', { name: 'Editar produto' });
    expect(within(janela).getByRole('switch', { name: 'Produto ativo' })).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: /Excluir definitivamente/ }));
    const senha = await confirmarComSenha(SENHA_TESTE, 'Excluir definitivamente');
    expect(within(senha).getByText('Produto “Produto Com Foto A” (SKU-A)')).toBeInTheDocument();
    await vi.waitFor(() => expect(deletes()).toEqual([{ caminho: '/produtos/1/definitivo', corpo: { senha_confirmacao: SENHA_TESTE } }]));
  });

  it('409 PRODUTO_TEM_PEDIDOS: a janela continua aberta com a mensagem do servidor ("use desativar")', async () => {
    falarComApi();
    const comPedidos = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => (init?.method === 'DELETE'
      ? new Response(JSON.stringify({ sucesso: false, mensagem: 'Este produto tem pedidos, use desativar.', codigo: 'PRODUTO_TEM_PEDIDOS' }), { status: 409 })
      : comPedidos(url, init)));
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Com Foto A' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Editar produto' })).getByRole('button', { name: /Excluir definitivamente/ }));
    const senha = await confirmarComSenha(SENHA_TESTE, 'Excluir definitivamente');
    expect(await within(senha).findByRole('alert')).toHaveTextContent('Este produto tem pedidos, use desativar.');
    expect(screen.getByRole('dialog', { name: 'Digite a sua senha para excluir' })).toBeInTheDocument();
  });

  it('salvar a edição nunca manda imagem_url (a foto só sai pelo DELETE com a senha)', async () => {
    falarComApi();
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Com Foto A' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Editar produto' })).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true));
    const patch = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(JSON.parse(String(patch[1]!.body))).not.toHaveProperty('imagem_url');
    expect(deletes()).toEqual([]);
  });

  it('"Remover foto" pede a senha e manda o DELETE da imagem; produto sem foto não tem o botão', async () => {
    falarComApi();
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Produto Sem Foto B' }));
    expect(within(screen.getByRole('dialog', { name: 'Editar produto' })).queryByRole('button', { name: /Remover a foto/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    await userEvent.click(screen.getByRole('button', { name: 'Editar Produto Com Foto A' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Editar produto' })).getByRole('button', { name: 'Remover a foto de Produto Com Foto A' }));
    await confirmarComSenha(SENHA_TESTE, 'Remover foto');
    await vi.waitFor(() => expect(deletes()).toEqual([{ caminho: '/produtos/1/imagem', corpo: { senha_confirmacao: SENHA_TESTE } }]));
  });
});
