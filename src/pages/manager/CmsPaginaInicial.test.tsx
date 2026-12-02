import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});

import { api, ApiError } from '../../api/client';
import { PADRAO_ABERTURA, PADRAO_BENEFICIOS, PADRAO_FAIXA } from '../../data/paginaInicial';
import CmsPaginaInicial from './CmsPaginaInicial';
import { confirmarComSenha, SENHA_TESTE } from '../../test/exclusao';

let blocos: { chave: string; ativo: boolean; conteudo: unknown }[] = [];

beforeEach(() => {
  blocos = [];
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string) => (path === '/cms/blocos' ? { blocos } : {}));
  for (const m of [api.post, api.put, api.patch, api.del]) vi.mocked(m).mockReset().mockResolvedValue({});
  vi.stubGlobal('confirm', vi.fn(() => true));
});
afterEach(() => vi.unstubAllGlobals());

const abrir = () => render(<MemoryRouter><CmsPaginaInicial /></MemoryRouter>);
const secao = (nome: string | RegExp) => screen.getByRole('form', { name: nome });

describe('Conteúdo > Página inicial', () => {
  it('sem blocos salvos: campos vazios com o padrão de exemplo, prévia com o padrão e selo "Padrão"', async () => {
    abrir();
    const form = await screen.findByRole('form', { name: 'Abertura (topo da página)' });
    const titulo = within(form).getByLabelText('Título');
    expect(titulo).toHaveValue('');
    expect(titulo).toHaveAttribute('placeholder', PADRAO_ABERTURA.titulo);
    expect(within(screen.getByLabelText('Prévia da abertura')).getByText(PADRAO_ABERTURA.titulo)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Prévia da faixa')).getByText(PADRAO_FAIXA.titulo)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Prévia dos benefícios')).getByText(PADRAO_BENEFICIOS[1].titulo)).toBeInTheDocument();
    expect(screen.getAllByText('Padrão', { selector: 'span.px-2' })).toHaveLength(4);
  });

  it('com bloco salvo: carrega os textos e a prévia acompanha a digitação, com contador', async () => {
    blocos = [{ chave: 'home.faixa', ativo: true, conteudo: { titulo: 'Ofertas da semana', imagens: [] } }];
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    const titulo = within(form).getByLabelText('Título');
    expect(titulo).toHaveValue('Ofertas da semana');
    expect(within(form).getByText('17/90')).toBeInTheDocument();
    await userEvent.clear(titulo);
    await userEvent.type(titulo, 'Novo <b>título');
    expect(titulo).toHaveValue('Novo btítulo'); // só texto: < e > saem
    expect(within(screen.getByLabelText('Prévia da faixa')).getByText('Novo btítulo')).toBeInTheDocument();
    expect(within(form).getByText('12/90')).toBeInTheDocument();
    expect(titulo).toHaveAttribute('maxLength', '90');
  });

  it('salvar pede confirmação e envia PUT /cms/blocos/home.beneficios com o padrão nos campos vazios', async () => {
    abrir();
    const form = await screen.findByRole('form', { name: 'Benefícios' });
    await userEvent.type(within(form).getByLabelText('Título do benefício 2'), 'Entrega rápida');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(confirm).toHaveBeenCalledWith('Publicar esta seção na página inicial da loja agora?');
    await vi.waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put).toHaveBeenCalledWith('/cms/blocos/home.beneficios', {
      ativo: true,
      conteudo: { itens: [
        { titulo: PADRAO_BENEFICIOS[0].titulo, texto: null },
        { titulo: 'Entrega rápida', texto: null },
        { titulo: PADRAO_BENEFICIOS[2].titulo, texto: null },
      ] },
    });
  });

  it('cancelar a confirmação não salva', async () => {
    vi.mocked(confirm).mockReturnValue(false);
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(api.put).not.toHaveBeenCalled();
  });

  it('abertura: texto do botão sem destino é recusado antes de enviar', async () => {
    abrir();
    const form = await screen.findByRole('form', { name: 'Abertura (topo da página)' });
    await userEvent.type(within(form).getByLabelText('Texto do botão'), 'Comprar');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(await within(form).findByText(/Escolha para onde o botão leva/)).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('"Restaurar padrão" de seção personalizada pede a senha, apaga o bloco (DELETE com senha) e limpa os campos', async () => {
    blocos = [{ chave: 'home.faixa', ativo: true, conteudo: { titulo: 'Ofertas da semana', imagens: [] } }];
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    await userEvent.click(within(form).getByRole('button', { name: 'Restaurar padrão' }));
    await confirmarComSenha();
    await vi.waitFor(() => expect(api.del).toHaveBeenCalledWith('/cms/blocos/home.faixa', { senha_confirmacao: SENHA_TESTE }));
    await vi.waitFor(() => expect(within(secao(/Faixa/)).getByLabelText('Título')).toHaveValue(''));
    expect(within(secao(/Faixa/)).getByLabelText('Título')).toHaveValue('');
  });

  it('"Restaurar padrão" numa seção que nunca foi salva só limpa, sem chamar a API', async () => {
    abrir();
    const form = await screen.findByRole('form', { name: 'Benefícios' });
    await userEvent.type(within(form).getByLabelText('Título do benefício 1'), 'X');
    await userEvent.click(within(form).getByRole('button', { name: 'Restaurar padrão' }));
    expect(api.del).not.toHaveBeenCalled();
    expect(within(form).getByLabelText('Título do benefício 1')).toHaveValue('');
  });

  it('foto: envia por POST /cms/imagens (campo "arquivo") e salva a URL devolvida', async () => {
    vi.mocked(api.post).mockResolvedValue({ url: '/arquivos/uploads/abc.webp' });
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    const arquivo = new File(['x'], 'foto.webp', { type: 'image/webp' });
    await userEvent.upload(within(form).getByLabelText('Enviar a foto 1 de imagens da faixa'), arquivo);
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled());
    const [caminho, corpo] = vi.mocked(api.post).mock.calls[0];
    expect(caminho).toBe('/cms/imagens');
    expect((corpo as FormData).get('arquivo')).toBe(arquivo);
    expect(await within(form).findByRole('button', { name: 'Remover a foto 1 de imagens da faixa' })).toBeInTheDocument();
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(api.put).toHaveBeenCalledWith('/cms/blocos/home.faixa',
      { ativo: true, conteudo: { titulo: PADRAO_FAIXA.titulo, imagens: ['/arquivos/uploads/abc.webp'] } }));
  });

  it('foto de tipo não aceito é recusada sem enviar', async () => {
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    await userEvent.upload(within(form).getByLabelText('Enviar a foto 2 de imagens da faixa'), new File(['x'], 'a.gif', { type: 'image/gif' }), { applyAccept: false });
    expect(await within(form).findByText('Use uma imagem JPG, PNG ou WEBP.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('Conteúdo > Página inicial > Painéis de marca', () => {
  const MARCAS = ['risque', 'kimberly-clark', 'bic', 'baruel', 'granado', 'colgate-palmolive', 'phebo']
    .map((slug, i) => ({ id_marca: i + 1, nome: slug === 'phebo' ? 'Phebo' : slug, slug, ativo: true }));
  beforeEach(() => {
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === '/cms/blocos') return { blocos };
      if (path === '/marcas') return { marcas: MARCAS };
      if (path === '/produtos') return { produtos: [{ id_produto: 4, nome: 'Esmalte Vermelho', imagem_url: '/arquivos/uploads/esmalte.webp' }] };
      return {};
    });
  });
  const secaoMarcas = async () => screen.findByRole('form', { name: 'Painéis de marca' });
  const ordem = (form: HTMLElement) => within(within(form).getByRole('list', { name: 'Painéis de marca' })).getAllByRole('listitem')
    .map((li) => li.querySelector('.truncate')?.textContent);

  it('sem configuração: a lista vem de src/data/brands.ts (fallback), com prévia de cada painel', async () => {
    abrir();
    const form = await secaoMarcas();
    expect(ordem(form)).toEqual(['Risqué', 'Kimberly-Clark', 'Bic', 'Baruel', 'Granado', 'Colgate-Palmolive']);
    expect(screen.getByLabelText('Prévia do painel Risqué')).toHaveClass('painel-azul-escuro');
  });

  it('setas reordenam; liga/desliga; cor da paleta; salvar envia home.marcas na ordem da tela', async () => {
    abrir();
    const form = await secaoMarcas();
    await userEvent.click(within(form).getByRole('button', { name: 'Descer Risqué' }));
    expect(ordem(form).slice(0, 2)).toEqual(['Kimberly-Clark', 'Risqué']);
    expect(within(form).getByRole('button', { name: 'Subir Kimberly-Clark' })).toBeDisabled();
    await userEvent.click(within(form).getByRole('switch', { name: 'Mostrar Bic' }));
    const risque = within(form).getAllByRole('listitem')[1];
    await userEvent.click(within(risque).getByRole('button', { name: 'Editar' }));
    const cores = within(form).getByRole('radiogroup', { name: 'Cor do painel de Risqué' });
    expect(within(cores).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Azul escuro', 'Azul', 'Vermelho', 'Verde', 'Roxo', 'Grafite', 'Outra cor']);
    await userEvent.click(within(cores).getByRole('radio', { name: 'Verde' }));
    expect(screen.getByLabelText('Prévia do painel Risqué')).toHaveClass('painel-verde');
    await userEvent.type(within(form).getByLabelText('Texto do painel de Risqué'), 'Cores novas');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(api.put).toHaveBeenCalled());
    const [caminho, corpo] = vi.mocked(api.put).mock.calls[0] as [string, { conteudo: { itens: Record<string, unknown>[] } }];
    expect(caminho).toBe('/cms/blocos/home.marcas');
    expect(corpo.conteudo.itens.map((i) => i.marca_slug)).toEqual(['kimberly-clark', 'risque', 'bic', 'baruel', 'granado', 'colgate-palmolive']);
    expect(corpo.conteudo.itens[1]).toEqual({ marca_slug: 'risque', texto: 'Cores novas', cor: 'verde', imagem: null, ativo: true });
    expect(corpo.conteudo.itens[2]).toMatchObject({ marca_slug: 'bic', ativo: false, texto: null, cor: 'azul' });
  });

  const abrirCores = async (nome = 'Risqué') => {
    abrir();
    const form = await secaoMarcas();
    const item = within(form).getAllByRole('listitem').find((li) => within(li).queryByText(nome))!;
    await userEvent.click(within(item).getByRole('button', { name: 'Editar' }));
    return { form, cores: within(form).getByRole('radiogroup', { name: `Cor do painel de ${nome}` }) };
  };
  const enviado = async (form: HTMLElement, slug = 'risque') => {
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(api.put).toHaveBeenCalled());
    const corpo = vi.mocked(api.put).mock.calls[0][1] as { conteudo: { itens: { marca_slug: string; cor: string }[] } };
    return corpo.conteudo.itens.find((i) => i.marca_slug === slug)!.cor;
  };

  it('cor livre: "Outra cor" abre o seletor nativo e o campo #RRGGBB; envia o código em minúsculas e a prévia muda na hora', async () => {
    const { form, cores } = await abrirCores();
    await userEvent.click(within(cores).getByRole('radio', { name: 'Outra cor' }));
    expect(within(form).getByLabelText('Escolher outra cor para Risqué')).toHaveAttribute('type', 'color');
    const campo = within(form).getByLabelText(/Código da cor de Risqué/);
    await userEvent.clear(campo);
    await userEvent.type(campo, '#1A7F8E');
    expect(within(cores).getByRole('radio', { name: 'Outra cor' })).toHaveAttribute('aria-checked', 'true');
    expect(within(cores).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'false');
    const previa = screen.getByLabelText('Prévia do painel Risqué');
    expect(previa).toHaveClass('painel-livre');
    expect(previa.style.getPropertyValue('--painel-cor')).toBe('#1a7f8e');
    expect(previa).toHaveAttribute('data-texto', 'claro');
    // O seletor nativo também muda a cor.
    fireEvent.change(within(form).getByLabelText('Escolher outra cor para Risqué'), { target: { value: '#0f3d5c' } });
    expect(campo).toHaveValue('#0F3D5C');
    expect(await enviado(form)).toBe('#0f3d5c');
  });

  it('código inválido mostra o erro na hora e não troca a cor; uma das 6 cores digitada vai com o nome antigo', async () => {
    const { form, cores } = await abrirCores();
    await userEvent.click(within(cores).getByRole('radio', { name: 'Outra cor' }));
    const campo = within(form).getByLabelText(/Código da cor de Risqué/);
    await userEvent.clear(campo);
    await userEvent.type(campo, '#12G');
    expect(within(form).getByRole('alert')).toHaveTextContent('Use o formato #RRGGBB, por exemplo #1F5C3A.');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Prévia do painel Risqué')).not.toHaveClass('painel-livre');
    await userEvent.clear(campo);
    await userEvent.type(campo, '1F5C3A'); // a amostra do Verde, sem o #
    expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(cores).getByRole('radio', { name: 'Verde' })).toHaveAttribute('aria-checked', 'true');
    expect(await enviado(form)).toBe('verde');
  });

  it('as 6 cores antigas continuam indo pelo nome', async () => {
    const { form, cores } = await abrirCores();
    for (const nome of ['Azul escuro', 'Azul', 'Vermelho', 'Verde', 'Roxo', 'Grafite']) {
      await userEvent.click(within(cores).getByRole('radio', { name: nome }));
      expect(within(cores).getByRole('radio', { name: nome })).toHaveAttribute('aria-checked', 'true');
    }
    expect(screen.getByLabelText('Prévia do painel Risqué')).toHaveClass('painel-grafite');
    expect(await enviado(form)).toBe('grafite');
  });

  it('painel com cor clara: texto escuro na prévia; cor sem contraste bom mostra o aviso, sem bloquear o salvar', async () => {
    const { form, cores } = await abrirCores();
    await userEvent.click(within(cores).getByRole('radio', { name: 'Outra cor' }));
    const campo = within(form).getByLabelText(/Código da cor de Risqué/);
    await userEvent.clear(campo);
    await userEvent.type(campo, '#F5D000');
    const previa = screen.getByLabelText('Prévia do painel Risqué');
    expect(previa).toHaveAttribute('data-texto', 'escuro');
    expect(previa.style.color).toBe('rgb(20, 26, 63)');
    expect(within(form).queryByRole('status')).not.toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, '#777777');
    expect(within(form).getByRole('status')).toHaveTextContent('Com esta cor o texto do painel fica difícil de ler.');
    expect(await enviado(form)).toBe('#777777');
  });

  it('cor recusada pelo back (400 ou 422) mostra a mensagem dele no seletor de cor do painel certo', async () => {
    for (const status of [400, 422]) {
      vi.mocked(api.put).mockReset().mockRejectedValueOnce(new ApiError(status, 'cor deve ser um dos nomes da lista ou um código #RRGGBB', 'VALIDACAO',
        [{ campo: 'conteudo.itens[1].cor', mensagem: 'cor deve ser um dos nomes da lista ou um código #RRGGBB' }]));
      const { unmount } = render(<MemoryRouter><CmsPaginaInicial /></MemoryRouter>);
      const form = await secaoMarcas();
      await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
      // itens[1] é o segundo painel da lista (Kimberly-Clark): ele abre com o erro embaixo das cores.
      const cores = await within(form).findByRole('radiogroup', { name: 'Cor do painel de Kimberly-Clark' });
      expect(cores.parentElement).toHaveTextContent('cor deve ser um dos nomes da lista ou um código #RRGGBB');
      expect(within(form).getByText('Confira a cor destacada.')).toBeInTheDocument();
      // Trocar a cor tira o erro.
      await userEvent.click(within(cores).getByRole('radio', { name: 'Roxo' }));
      expect(cores.parentElement).not.toHaveTextContent('cor deve ser um dos nomes da lista');
      unmount();
    }
  });

  it('outro erro de validação (sem campo de cor) mostra a mensagem do back na seção', async () => {
    vi.mocked(api.put).mockReset().mockRejectedValueOnce(new ApiError(422, 'Marca inexistente ou repetida.', 'VALIDACAO', [{ campo: 'conteudo.itens[0].marca_slug', mensagem: 'Marca inexistente ou repetida.' }]));
    abrir();
    const form = await secaoMarcas();
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(await within(form).findByText('Marca inexistente ou repetida.')).toBeInTheDocument();
  });

  it('painel fechado: o nome da marca tem espaço garantido (base 7rem, reticências e dica com o nome inteiro)', async () => {
    abrir();
    const form = await secaoMarcas();
    const nome = within(within(form).getAllByRole('listitem')[0]).getByText('Risqué');
    expect(nome).toHaveClass('flex-[1_1_7rem]', 'truncate', 'min-w-0');
    expect(nome).not.toHaveClass('flex-1');
    expect(nome).toHaveAttribute('title', 'Risqué');
  });

  it('cor livre que vem do back (maiúsculas) abre marcada em "Outra cor", com o código no campo', async () => {
    blocos = [{ chave: 'home.marcas', ativo: true, conteudo: { itens: [
      { marca_slug: 'risque', texto: null, cor: '#1A7F8E', imagem: null, ativo: true, marca: { id_marca: 1, nome: 'Risqué', slug: 'risque' } },
    ] } }];
    const { form, cores } = await abrirCores();
    expect(within(cores).getByRole('radio', { name: 'Outra cor' })).toHaveAttribute('aria-checked', 'true');
    expect(within(form).getByLabelText(/Código da cor de Risqué/)).toHaveValue('#1A7F8E');
    expect(await enviado(form)).toBe('#1a7f8e');
  });

  it('foto de um produto da marca; "Restaurar padrão deste painel" volta texto, cor e foto', async () => {
    blocos = [{ chave: 'home.marcas', ativo: true, conteudo: { itens: [
      { marca_slug: 'risque', texto: 'Texto antigo', cor: 'roxo', imagem: null, ativo: true, marca: { id_marca: 1, nome: 'Risqué', slug: 'risque' } },
    ] } }];
    abrir();
    const form = await secaoMarcas();
    expect(ordem(form)).toEqual(['Risqué']);
    await userEvent.click(within(form).getByRole('button', { name: 'Editar' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Foto de um produto' }));
    await userEvent.click(await within(form).findByRole('button', { name: 'Usar a foto de Esmalte Vermelho' }));
    expect(api.get).toHaveBeenCalledWith('/produtos', { marca: 'risque', limite: 12 });
    expect(within(form).getByRole('button', { name: 'Usar a padrão' })).toBeInTheDocument();
    await userEvent.click(within(form).getByRole('button', { name: 'Restaurar padrão deste painel' }));
    expect(within(form).getByLabelText('Texto do painel de Risqué')).toHaveValue('');
    expect(within(form).getByRole('radio', { name: 'Azul escuro' })).toHaveAttribute('aria-checked', 'true');
    expect(within(form).queryByRole('button', { name: 'Usar a padrão' })).not.toBeInTheDocument();
  });

  it('adicionar uma marca cadastrada que não está na lista', async () => {
    abrir();
    const form = await secaoMarcas();
    await vi.waitFor(() => expect(within(form).getByRole('combobox', { name: 'Adicionar marca' })).toBeInTheDocument());
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Adicionar marca' }), 'phebo');
    await userEvent.click(within(form).getByRole('button', { name: 'Adicionar' }));
    expect(ordem(form).slice(-1)[0]).toBe('Phebo');
  });
});
