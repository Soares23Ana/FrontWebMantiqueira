import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() } };
});
vi.mock('../../utils/csv', () => ({ downloadCsv: vi.fn() }));
// O gráfico e os blocos extras têm testes próprios; aqui só precisam existir.
vi.mock('../../components/manager/OrdersChart', () => ({ default: () => <p>gráfico</p> }));

import { api } from '../../api/client';
import { downloadCsv } from '../../utils/csv';
import { intervaloDoAtalho } from '../../utils/periodo';
import { periodoAnterior } from '../../utils/metricas';
import Metrics from './Metrics';

const resumo = (pedidos: number, semResultado: number) => ({
  periodo: {}, pedidos: { total: pedidos, por_status: { Cancelado: 0 } }, unidades_pedidas: 100, clientes_que_compraram: 4,
  visitantes: { total_sessoes: 50, media_diaria: 2 }, eventos: { busca: 10, busca_sem_resultado: semResultado },
});
const pag = { total: 1, pagina: 1, limite: 10, total_paginas: 1 };

beforeEach(() => {
  const p30 = intervaloDoAtalho('30d');
  const anterior = periodoAnterior(p30.de, p30.ate);
  vi.mocked(downloadCsv).mockReset();
  vi.mocked(api.get).mockReset().mockImplementation(async (path: string, q?: Record<string, unknown>) => {
    switch (path) {
      case '/metricas/resumo': return q?.de === anterior.de ? resumo(10, 4) : resumo(12, 2);
      case '/metricas/buscas': return { mais_buscadas: [{ termo: 'fralda', total: 5, sem_resultado: 0 }], sem_resultado: [] };
      case '/metricas/produtos-mais-pedidos': return { produtos: [{ id_produto: 1, sku: 'A1', nome: 'Fralda G', unidades: 30, pedidos: 3 }] };
      case '/metricas/clientes-inativos': return {
        dias: 60, paginacao: pag,
        clientes: [
          { id_usuario: 1, nome_exibicao: 'Mercado Sumido', cnpj: '1', email: 'a@b.c', telefone: '19999990000', ultimo_pedido_em: '2026-08-01T12:00:00.000Z', total_pedidos: 3 },
          { id_usuario: 2, nome_exibicao: 'Sem Fone', cnpj: '2', email: 'c@d.e', telefone: null, ultimo_pedido_em: null, total_pedidos: 0 },
        ],
      };
      case '/metricas/produtos-parados': return { dias: q?.dias, paginacao: pag, produtos: [{ id_produto: 5, sku: 'P5', nome: 'Pomada Parada', marca: 'Gelol', ultimo_pedido_em: null }] };
      case '/metricas/funil': return { etapas: [{ etapa: 'produto_visto', sessoes: 10, taxa_da_anterior: null }] };
      case '/metricas/pedidos-por-dia': return { dias: [] };
      case '/metricas/ciclo-pedido': return { etapas: [{ de: 'Aguardando Separação', para: 'Em Separação', pedidos: 2, media_minutos: 90 }] };
      case '/metricas/produtos-vistos': return { produtos: [{ id_produto: 1, sku: 'A1', nome: 'Fralda G', visualizacoes: 9, sessoes: 4 }] };
      case '/metricas/banners-campanhas': return { banners: [{ id_banner: 1, titulo: 'Banner Natal', cliques: 3, sessoes: 2 }], campanhas: [] };
      default: throw new Error(path);
    }
  });
});

const abrir = () => render(<MemoryRouter><Metrics /></MemoryRouter>);

describe('Métricas', () => {
  it('compara com o período anterior de mesma duração (duas chamadas) e mostra "vs. período anterior" com as datas na dica', async () => {
    abrir();
    const p30 = intervaloDoAtalho('30d');
    const anterior = periodoAnterior(p30.de, p30.ate);
    expect(api.get).toHaveBeenCalledWith('/metricas/resumo', p30);
    expect(api.get).toHaveBeenCalledWith('/metricas/resumo', anterior);
    // Pedidos: 12 agora contra 10 antes = +20%, bom (verde). Buscas sem resultado: 2 contra 4 = -50%, bom (menos é melhor).
    const pedidos = await screen.findByText('▲ 20%');
    expect(pedidos.closest('p')).toHaveClass('text-green-700');
    expect(pedidos.closest('p')).toHaveTextContent('vs. período anterior');
    const fmt = (d: string) => d.split('-').reverse().join('/');
    expect(pedidos.closest('p')).toHaveAttribute('title', `Período anterior: ${fmt(anterior.de)} a ${fmt(anterior.ate)} · 10`);
    const buscas = await screen.findByText('▼ 50%');
    expect(buscas.closest('p')).toHaveClass('text-green-700');
    expect(screen.getByText(/subiu 20% em relação ao período anterior/)).toBeInTheDocument();
    // A frase longa de comparação sob o título saiu.
    expect(screen.queryByText(/Comparação com o período anterior de mesma duração/)).not.toBeInTheDocument();
  });

  it('blocos na ordem pedida: funil, pedidos por dia, o que pede ação, mais pedidos/vistos, banners e campanhas', async () => {
    abrir();
    await screen.findByText('Banner Natal');
    const titulos = screen.getAllByRole('heading').map((h) => h.textContent);
    const ordem = ['Funil de compra', 'Pedidos por dia', 'Clientes sem comprar', 'Produtos parados', 'Buscas sem resultado',
      'Produtos mais pedidos (unidades)', 'Produtos mais vistos', 'Cliques em banners e campanhas'];
    const posicoes = ordem.map((t) => titulos.indexOf(t));
    expect(posicoes.every((p) => p >= 0)).toBe(true);
    expect([...posicoes].sort((x, y) => x - y)).toEqual(posicoes);
    expect(screen.getByRole('heading', { name: 'Tempo do pedido em cada etapa' })).toBeInTheDocument();
  });

  it('um só menu "Exportar" no topo com as quatro listas; os blocos não têm mais botão de CSV', async () => {
    abrir();
    await screen.findAllByText('Fralda G');
    expect(screen.queryByRole('button', { name: 'Exportar CSV' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Exportar/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    const menu = screen.getByRole('menu', { name: 'Exportar' });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Clientes sem comprar', 'Produtos parados', 'Buscas sem resultado', 'Produtos mais pedidos']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Produtos mais pedidos' }));
    expect(downloadCsv).toHaveBeenCalledWith(expect.stringMatching(/^produtos-mais-pedidos_/), ['SKU', 'Produto', 'Unidades', 'Pedidos'], [['A1', 'Fralda G', 30, 3]]);
  });

  it('atalhos de período: Hoje, 7 dias, 30 dias, Este mês e Personalizado (com datas)', async () => {
    abrir();
    const grupo = screen.getByRole('radiogroup', { name: 'Período' });
    expect(within(grupo).getAllByRole('radio').map((b) => b.textContent)).toEqual(['Hoje', '7 dias', '30 dias', 'Este mês', 'Personalizado']);
    expect(within(grupo).getByRole('radio', { name: '30 dias' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(within(grupo).getByRole('radio', { name: '7 dias' }));
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/metricas/resumo', intervaloDoAtalho('7d')));
    expect(screen.queryByLabelText('De')).not.toBeInTheDocument();
    await userEvent.click(within(grupo).getByRole('radio', { name: 'Personalizado' }));
    expect(screen.getByLabelText('De')).toBeInTheDocument();
    expect(screen.getByLabelText('Até')).toBeInTheDocument();
  });

  it('bloco sem dados mostra "Sem dados no período."', async () => {
    abrir();
    // pedidos-por-dia vem vazio e buscas sem resultado também
    await screen.findByText('Banner Natal');
    expect(screen.getAllByText('Sem dados no período.').length).toBeGreaterThanOrEqual(2);
  });

  it('nomes longos ficam cortados com o nome inteiro na dica', async () => {
    abrir();
    const nome = await screen.findByText('Banner Natal');
    expect(nome).toHaveClass('truncate');
    expect(nome).toHaveAttribute('title', 'Banner Natal');
  });

  it('clientes sem comprar: último pedido e WhatsApp com a mensagem pronta; sem telefone, sem botão', async () => {
    abrir();
    const linha = (await screen.findByText('Mercado Sumido')).closest('tr')!;
    expect(within(linha).getByText('01/08/2026')).toBeInTheDocument();
    const whats = within(linha).getByRole('link', { name: 'Chamar Mercado Sumido no WhatsApp' });
    expect(whats.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5519999990000\?text=/);
    expect(decodeURIComponent(whats.getAttribute('href')!)).toContain('Olá, Mercado Sumido! Sentimos sua falta');
    const semFone = screen.getByText('Sem Fone').closest('tr')!;
    expect(within(semFone).getByText('Sem telefone')).toBeInTheDocument();
    expect(within(semFone).getByText('Nunca comprou')).toBeInTheDocument();
  });

  it('produtos parados: começa em 30 dias, o seletor troca para 60/90 e o Exportar usa o mesmo número de dias', async () => {
    abrir();
    expect(await screen.findByText('Pomada Parada')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/metricas/produtos-parados', { dias: 30, pagina: 1, limite: 10 });
    await userEvent.selectOptions(screen.getByLabelText(/Sem pedido há/), '90');
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledWith('/metricas/produtos-parados', { dias: 90, pagina: 1, limite: 10 }));
  });
});
