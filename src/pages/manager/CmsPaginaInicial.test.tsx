import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});

import { api } from '../../api/client';
import { PADRAO_ABERTURA, PADRAO_BENEFICIOS, PADRAO_FAIXA } from '../../data/paginaInicial';
import CmsPaginaInicial from './CmsPaginaInicial';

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

  it('"Restaurar padrão" pede confirmação, apaga o bloco (DELETE) e limpa os campos', async () => {
    blocos = [{ chave: 'home.faixa', ativo: true, conteudo: { titulo: 'Ofertas da semana', imagens: [] } }];
    abrir();
    const form = await screen.findByRole('form', { name: /Faixa/ });
    await userEvent.click(within(form).getByRole('button', { name: 'Restaurar padrão' }));
    await vi.waitFor(() => expect(api.del).toHaveBeenCalledWith('/cms/blocos/home.faixa'));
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
    expect(within(cores).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Azul escuro', 'Azul', 'Vermelho', 'Verde', 'Roxo', 'Grafite']);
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
