import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>();
  return { ...real, api: { get: vi.fn() } };
});

import { api } from '../api/client';
import { brands } from '../data/brands';
import { corParaEnviar, estiloPainel, lerCor, luminancia, normalizarHex, paineisFinais, textoParaCor } from '../data/paletaMarcas';
import { limparBlocosHome } from '../hooks/useBlocosHome';
import BrandPanels, { estiloNome } from './BrandPanels';
import TextRoll from './TextRoll';

beforeEach(() => { limparBlocosHome(); vi.mocked(api.get).mockReset(); });
// Nome que o leitor de tela ouve (as letras do efeito ficam escondidas dele).
const nome = (h: HTMLElement) => h.querySelector('[role="img"]')?.getAttribute('aria-label');

describe('TextRoll: nome sem sobra cortada e sem quebra no hífen', () => {
  it('estrutura: cada palavra num recorte com folga para acento e perna; a cópia que entra fica fora do recorte em repouso', () => {
    const { container } = render(<h2 className="group/roll"><TextRoll>Risqué</TextRoll></h2>);
    expect(screen.getByRole('img', { name: 'Risqué' })).toBeInTheDocument();
    const recortes = container.querySelectorAll('[data-recorte]');
    expect(recortes).toHaveLength(1);
    const recorte = recortes[0];
    expect(recorte).toHaveClass('overflow-hidden', 'whitespace-nowrap', 'py-[0.18em]', '-my-[0.18em]');
    const [fica, entra] = Array.from(recorte.children);
    // A cópia que entra tem a mesma folga e anda mais que a altura da letra + folgas: nada aparece em repouso.
    expect(entra).toHaveClass('absolute', 'inset-0', 'py-[0.18em]');
    for (const letra of Array.from(entra.children)) expect(letra).toHaveClass('translate-y-[1.4em]', 'group-hover/roll:translate-y-0');
    for (const letra of Array.from(fica.children)) expect(letra).toHaveClass('group-hover/roll:-translate-y-[1.4em]');
    expect(container).toMatchSnapshot();
  });

  it('"Kimberly-Clark" fica numa peça só (não quebra no hífen); espaços ainda separam', () => {
    const { container, rerender } = render(<TextRoll>Kimberly-Clark</TextRoll>);
    expect(container.querySelectorAll('[data-recorte]')).toHaveLength(1);
    rerender(<TextRoll>Granado Bebê</TextRoll>);
    expect(container.querySelectorAll('[data-recorte]')).toHaveLength(2);
  });

  it('tamanho fluido: nome mais longo, fonte menor (pela largura do bloco), com teto', () => {
    const curto = parseFloat(String(estiloNome('Bic').fontSize).split(',')[1]);
    const longo = parseFloat(String(estiloNome('Kimberly-Clark').fontSize).split(',')[1]);
    expect(longo).toBeLessThan(curto);
    expect(estiloNome('Kimberly-Clark').fontSize).toMatch(/^min\(var\(--teto\), [\d.]+cqi\)$/);
  });
});

describe('Painéis de marca na loja', () => {
  it('sem configuração no CMS: os de src/data/brands.ts, com as mesmas cores de antes', async () => {
    vi.mocked(api.get).mockResolvedValue({ blocos: [] });
    render(<MemoryRouter><BrandPanels /></MemoryRouter>);
    const titulos = await screen.findAllByRole('heading', { level: 2 });
    expect(titulos.map(nome)).toEqual(brands.map((b) => b.name));
    expect(titulos[0].closest('article')).toHaveClass('bg-brand-dark', 'painel-azul-escuro');
    expect(titulos[1].closest('article')).toHaveClass('bg-accent', 'painel-vermelho');
  });

  it('com home.marcas: ordem, cor da paleta e texto do CMS; texto/foto vazios usam o padrão; desligados somem', async () => {
    vi.mocked(api.get).mockResolvedValue({ blocos: [{ chave: 'home.marcas', ativo: true, conteudo: { itens: [
      { marca_slug: 'bic', texto: 'Canetas e mais', cor: 'verde', imagem: null, ativo: true, marca: { id_marca: 3, nome: 'Bic', slug: 'bic' } },
      { marca_slug: 'risque', texto: null, cor: 'roxo', imagem: '/arquivos/uploads/r.webp', ativo: true, marca: { id_marca: 1, nome: 'Risqué', slug: 'risque' } },
      { marca_slug: 'granado', texto: null, cor: 'azul', imagem: null, ativo: false, marca: { id_marca: 5, nome: 'Granado', slug: 'granado' } },
    ] } }] });
    render(<MemoryRouter><BrandPanels /></MemoryRouter>);
    const bic = await screen.findByRole('heading', { level: 2, name: 'Bic' });
    expect(screen.getAllByRole('heading', { level: 2 }).map(nome)).toEqual(['Bic', 'Risqué']);
    const painel = bic.closest('article')!;
    expect(painel).toHaveClass('painel-verde');
    expect(within(painel).getByText('Canetas e mais')).toBeInTheDocument();
    const risque = screen.getByRole('heading', { level: 2, name: 'Risqué' }).closest('article')!;
    expect(within(risque).getByText(brands[0].text)).toBeInTheDocument();
    expect(risque).toHaveClass('painel-roxo');
  });

  it('paineisFinais: marca sem texto editorial e sem texto no CMS fica sem parágrafo', () => {
    expect(paineisFinais([{ marca_slug: 'nova', texto: null, cor: 'grafite', imagem: null, marca: { id_marca: 9, nome: 'Nova', slug: 'nova' } }]))
      .toEqual([{ slug: 'nova', nome: 'Nova', texto: '', classe: 'bg-[#2d3340] painel-grafite text-white', estilo: {}, textoEscuro: false, imagem: null }]);
  });
});

describe('Cor livre dos painéis de marca', () => {
  it('normaliza #RRGGBB, manda o nome antigo para as 6 cores e o código em minúsculas para as outras', () => {
    expect(normalizarHex(' #1A7F8E ')).toBe('#1a7f8e');
    expect(normalizarHex('1a7f8e')).toBe('#1a7f8e');
    for (const ruim of ['#12', '#1a7f8', '#1a7f8eg', 'azul', '']) expect(normalizarHex(ruim)).toBeNull();
    expect(corParaEnviar('verde')).toBe('verde');
    expect(corParaEnviar('#1F5C3A')).toBe('verde');
    expect(corParaEnviar('#1A7F8E')).toBe('#1a7f8e');
    expect(lerCor('nada')).toBe('azul-escuro');
  });

  it('texto escuro em cor clara, claro em cor escura; aviso só quando nem um nem outro tem contraste bom', () => {
    expect(textoParaCor('#f5d000')).toMatchObject({ escuro: true, ilegivel: false });
    expect(textoParaCor('#0f3d5c')).toMatchObject({ escuro: false, ilegivel: false });
    expect(textoParaCor('#777777').ilegivel).toBe(true);
    expect(textoParaCor('verde')).toMatchObject({ escuro: false, ilegivel: false });
  });

  it('cor livre vira "painel-livre" com o gradiente do noturno gerado do próprio código; as 6 seguem com as classes de antes', () => {
    const v = estiloPainel('#1a7f8e');
    expect(v.classe).toBe('painel-livre');
    const estilo = v.estilo as Record<string, string>;
    expect(estilo['--painel-cor']).toBe('#1a7f8e');
    expect(luminancia(estilo['--painel-escuro'])).toBeLessThan(luminancia('#1a7f8e'));
    expect(luminancia(estilo['--painel-claro'])).toBeGreaterThan(luminancia('#1a7f8e'));
    expect(estiloPainel('roxo')).toEqual({ classe: 'bg-[#4b2a85] painel-roxo text-white', estilo: {}, textoEscuro: false });
    const [p] = paineisFinais([{ marca_slug: 'nova', texto: 'Oi', cor: '#F5D000', imagem: null, marca: { id_marca: 9, nome: 'Nova', slug: 'nova' } }]);
    expect(p).toMatchObject({ classe: 'painel-livre', textoEscuro: true });
  });
});
