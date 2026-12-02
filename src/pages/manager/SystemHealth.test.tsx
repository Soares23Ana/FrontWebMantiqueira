import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/client')>();
  return { ...real, api: { get: vi.fn() }, request: vi.fn() };
});

import { api, request } from '../../api/client';
import Badge from '../../components/manager/Badge';
import { frequencia, quando, quandoProxima, resultadoCurto } from '../../utils/saude';
import type { JobSaude } from '../../utils/saude';
import SystemHealth from './SystemHealth';

const job = (nome: string, extra: Partial<JobSaude> = {}): JobSaude => ({
  nome, descricao: `Descrição longa de ${nome}.`, expressao: '0 * * * *', ativo: true, proxima_execucao: null, ultima_execucao: '2026-12-02T06:00:00.000Z',
  ultimo_status: 'sucesso', ultimo_resultado: [], ultimo_erro: null, situacao: 'ok', atrasado: false, ...extra,
});

function saude(jobs: JobSaude[], extra: Record<string, unknown> = {}) {
  return {
    status: 'ok', versao: '1.4.0',
    banco: { status: 'conectado', latencia_ms: 3, migracoes_pendentes: [], tabelas_ausentes: [], aviso: null },
    processo: { iniciado_em: '2026-12-01T00:00:00.000Z', uptime_segundos: 100, node: 'v22', memoria_mb: 80 },
    uploads: { gravavel: true, arquivos: 120 }, rede: { avisos: [] }, jobs, ...extra,
  };
}

const SYNCS = Array.from({ length: 7 }, (_, i) => ({
  id_sincronizacao: i + 1, tipo: i % 2 ? 'estoque' : 'catalogo', origem: 'job', simulado: false, status: i === 0 ? 'falha' : 'sucesso',
  linhas: 10, criados: 1, atualizados: 2, inalterados: 7, desativados: 0, com_erro: i === 0 ? 2 : 0, movimentacoes_estoque: 0, mensagem: null,
  iniciado_em: '2026-12-02T05:00:00.000Z', finalizado_em: null, duracao_ms: 100, usuario: null,
}));

beforeEach(() => {
  vi.mocked(api.get).mockReset().mockResolvedValue({ importacoes: SYNCS, paginacao: { total: 40, pagina: 1, limite: 5, total_paginas: 8 } });
  vi.mocked(request).mockReset();
});
const abrir = () => render(<MemoryRouter><SystemHealth /></MemoryRouter>);

describe('Saúde do sistema: tradução', () => {
  it('nomes e frequências pela expressão cron', () => {
    expect(frequencia('0 * * * *')).toBe('A cada hora');
    expect(frequencia('*/30 * * * *')).toBe('A cada 30 min');
    expect(frequencia('0 0 * * *')).toBe('Todo dia à meia-noite');
    expect(frequencia('0 3 * * *')).toBe('Todo dia às 03:00');
    expect(frequencia('0 */3 * * *')).toBe('A cada 3 h');
    expect(frequencia('5 4 * * 1', 'estoque')).toBe('A cada 30 min');
  });

  it('resultados em português, nunca JSON cru', () => {
    const r = (ultimo_resultado: unknown, extra: Partial<JobSaude> = {}) => resultadoCurto({ ultimo_status: 'sucesso', ultimo_erro: null, ultima_execucao: 'x', ultimo_resultado, ...extra });
    expect(r('Nenhum arquivo para processar')).toBe('Nada para processar');
    expect(r([])).toBe('Nada para processar');
    expect(r({ ignorado: 'outra importação em andamento' }, { ultimo_status: 'ignorado' })).toBe('Adiada: outra importação em andamento');
    expect(r({ removidos: 10, anteriores_a: '2025-12-01', redefinicoes_senha: { removidos: 2, anteriores_a: '2026-11-25' } })).toBe('12 registros antigos removidos');
    expect(r({ previas_expiradas: 0, interrompidas: 0, pastas_removidas: 0 })).toBe('Nada a limpar');
    expect(r({ removidos: 1 })).toBe('1 registro antigo removido');
    expect(r([{ arquivo: 'catalogo.csv', status: 'sucesso' }, { arquivo: 'b.csv', status: 'falha', erro: 'x' }])).toBe('1 arquivo processado · 1 arquivo com falha');
    expect(r(null, { ultimo_status: 'falha', ultimo_erro: 'ECONNREFUSED ao abrir a pasta' })).toBe('Falhou: ECONNREFUSED ao abrir a pasta');
    for (const t of [r({ removidos: 3 }), r({ ignorado: 'x' }), r([{ arquivo: 'a', status: 'sucesso' }])]) expect(t).not.toMatch(/[{}[\]"]/);
  });

  it('datas relativas no horário de Brasília', () => {
    const agora = new Date('2026-12-02T15:00:00.000Z'); // 12:00 em Brasília
    expect(quando('2026-12-02T06:00:00.000Z', agora)).toBe('hoje 03:00');
    expect(quando('2026-12-02T02:15:00.000Z', agora)).toBe('ontem 23:15');
    expect(quandoProxima('2026-12-02T07:00:00.000Z', agora)).toBe('04:00');
    expect(quandoProxima('2026-12-03T03:00:00.000Z', agora)).toBe('amanhã 00:00');
    expect(quando('2026-11-28T13:00:00.000Z', agora)).toBe('28/11 10:00');
  });
});

describe('Saúde do sistema: tela', () => {
  it('tudo certo: resumo verde "Tudo funcionando", três cartões e nenhum aviso', async () => {
    vi.mocked(request).mockResolvedValue(saude([job('catalogo'), job('estoque', { expressao: '*/30 * * * *' })]));
    abrir();
    expect(await screen.findByTestId('resumo-tarefas')).toHaveTextContent('Tudo funcionando');
    for (const t of ['Banco', 'Fotos', 'Tarefas']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText('Conectado · 3 ms')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Avisos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Importação do catálogo')).toBeInTheDocument();
    expect(screen.getByText('Atualização de estoque')).toBeInTheDocument();
    expect(screen.getByText('A cada 30 min')).toBeInTheDocument();
  });

  it('com problemas: "2 tarefas precisam de atenção"; job desconhecido mostra o nome original; sem JSON cru', async () => {
    vi.mocked(request).mockResolvedValue(saude([
      job('catalogo', { ultimo_status: 'ignorado', ultimo_resultado: { ignorado: 'outra importação em andamento' }, situacao: 'degradado' }),
      job('limpeza-eventos', { expressao: '0 3 * * *', ultimo_resultado: { removidos: 12, anteriores_a: '2025-12-02' } }),
      job('estoque', { ultimo_status: 'falha', ultimo_erro: 'Arquivo inválido', ultimo_resultado: null, situacao: 'degradado' }),
      job('relatorio-x'),
    ], { status: 'degradado' }));
    abrir();
    expect(await screen.findByTestId('resumo-tarefas')).toHaveTextContent('2 tarefas precisam de atenção');
    expect(screen.getByText(/Adiada: outra importação em andamento/)).toBeInTheDocument();
    expect(screen.getByText(/12 registros antigos removidos/)).toBeInTheDocument();
    expect(screen.getByText(/Falhou: Arquivo inválido/)).toBeInTheDocument();
    expect(screen.getByText('relatorio-x')).toBeInTheDocument();
    expect(screen.getByText('Limpeza de dados antigos')).toBeInTheDocument();
    expect(screen.getByText('Todo dia às 03:00')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\{"|":/);
  });

  it('"Detalhes" começa recolhido e mostra a descrição longa e o resultado completo', async () => {
    vi.mocked(request).mockResolvedValue(saude([job('limpeza-importacoes', { ultimo_resultado: { previas_expiradas: 2, interrompidas: 0, pastas_removidas: 2 } })]));
    abrir();
    const detalhes = (await screen.findByText('Detalhes')).closest('details')!;
    expect(detalhes).not.toHaveAttribute('open');
    expect(within(detalhes).getByText('Descrição longa de limpeza-importacoes.')).not.toBeVisible();
    await userEvent.click(within(detalhes).getByText('Detalhes'));
    expect(detalhes).toHaveAttribute('open');
    expect(within(detalhes).getByText('previas expiradas: 2')).toBeVisible();
  });

  it('avisos só quando existem; últimas sincronizações: só 5 e o link para o histórico', async () => {
    vi.mocked(request).mockResolvedValue(saude([job('catalogo')], {
      status: 'degradado',
      banco: { status: 'conectado', latencia_ms: 3, migracoes_pendentes: ['20261201-x.js'], aviso: 'migrations pendentes: rode npm run preparar' },
      uploads: { gravavel: false, arquivos: 0 },
    }));
    abrir();
    const avisos = await screen.findByRole('list', { name: 'Avisos' });
    expect(within(avisos).getAllByRole('alert')).toHaveLength(2);
    expect(screen.getByText('1 atualização pendente')).toBeInTheDocument();
    expect(screen.getByText('Sem permissão de gravação')).toBeInTheDocument();
    const secao = screen.getByRole('region', { name: 'Últimas sincronizações' });
    await vi.waitFor(() => expect(within(secao).getAllByRole('listitem')).toHaveLength(5));
    expect(within(secao).getByText(/2 linhas com erro/)).toBeInTheDocument();
    expect(within(secao).getByRole('link', { name: 'Ver histórico completo' })).toHaveAttribute('href', '/gestor/importacao?aba=historico');
    expect(api.get).toHaveBeenCalledWith('/produtos/importacoes', { pagina: 1, limite: 5 });
  });

  it('selo de notificação com 0 não aparece', () => {
    const { container } = render(<Badge n={0} rotulo="0 avisos" />);
    expect(container).toBeEmptyDOMElement();
  });
});
