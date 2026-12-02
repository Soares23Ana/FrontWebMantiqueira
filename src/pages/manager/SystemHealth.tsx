import { Link } from 'react-router-dom';
import { api, request } from '../../api/client';
import Button from '../../components/Button';
import SectionHeader from '../../components/manager/SectionHeader';
import { ErrorState, Loading } from '../../components/State';
import { useApi } from '../../hooks/useApi';
import type { Importacao, Paginacao } from '../../types';
import { plural } from '../../utils/plural';
import { estadoTarefa, frequencia, nomeTarefa, quando, quandoProxima, resultadoCompleto, resultadoCurto } from '../../utils/saude';
import type { EstadoTarefa, JobSaude } from '../../utils/saude';

interface Saude {
  status: string;
  versao: string;
  banco: { status: string; latencia_ms: number | null; migracoes_pendentes: string[] | null; tabelas_ausentes?: string[]; aviso?: string | null };
  processo: { iniciado_em: string; uptime_segundos: number; node: string; memoria_mb: number };
  /** Pasta das fotos enviadas. Opcional: um back antigo não manda este campo. */
  uploads?: { gravavel: boolean; arquivos: number };
  rede?: { avisos?: string[] };
  jobs: JobSaude[];
}

const PONTO: Record<EstadoTarefa, string> = {
  ok: 'bg-green-600',
  atencao: 'bg-amber-500',
  falha: 'bg-accent',
  nunca: 'bg-black/25',
};
const ROTULO_ESTADO: Record<EstadoTarefa, string> = { ok: 'Funcionando', atencao: 'Precisa de atenção', falha: 'Falhou', nunca: 'Ainda não rodou' };

const TIPO_SYNC: Record<string, string> = {
  catalogo: 'Catálogo', carga_completa: 'Carga completa', estoque: 'Estoque', importacao_manual: 'Envio manual',
};
const STATUS_SYNC: Record<string, [string, EstadoTarefa]> = {
  sucesso: ['Concluída', 'ok'], parcial: ['Com avisos', 'atencao'], falha: ['Falhou', 'falha'], em_andamento: ['Em andamento', 'nunca'],
};

function Ponto({ estado }: { estado: EstadoTarefa }) {
  return <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PONTO[estado]}`} />;
}

/** Cartão pequeno do estado geral (Banco, Fotos, Tarefas). */
function Mini({ titulo, valor, estado }: { titulo: string; valor: string; estado: EstadoTarefa }) {
  return (
    <div className="flex min-w-0 items-start gap-2 rounded-card border border-black/10 bg-white p-4">
      <Ponto estado={estado} />
      <div className="min-w-0">
        <p className="text-sm text-muted">{titulo}</p>
        <p className="break-words font-extrabold">{valor}</p>
      </div>
    </div>
  );
}

// Saúde do sistema: estado geral, três cartões (Banco, Fotos, Tarefas), avisos só quando existem, as tarefas automáticas
// em linhas simples (sem tabela larga) e as 5 sincronizações mais recentes. Fonte: GET /saude/detalhado.
export default function SystemHealth() {
  const { data, loading, error, reload } = useApi(() => request<Saude>('/saude/detalhado', { raw: true }), []);
  const syncs = useApi(() => api.get<{ importacoes: Importacao[]; paginacao: Paginacao }>('/produtos/importacoes', { pagina: 1, limite: 5 }), []);
  const atualizar = () => { reload(); syncs.reload(); };

  const jobs = data?.jobs ?? [];
  const estados = jobs.map(estadoTarefa);
  const problemas = estados.filter((e) => e === 'atencao' || e === 'falha').length;
  const comFalha = estados.includes('falha');
  const bancoOk = data?.banco.status === 'conectado';
  const migracoes = data?.banco.migracoes_pendentes?.length ?? 0;
  const avisos = [
    ...(data?.banco.aviso ? [data.banco.aviso] : []),
    ...(data?.uploads && !data.uploads.gravavel ? ['A pasta de fotos não está gravável: novas fotos não serão salvas. Avise a equipe da nuvem.'] : []),
    ...(data?.rede?.avisos ?? []),
  ];

  return (
    <>
      <SectionHeader title="Saúde do sistema">
        <Button variant="ghost" onClick={atualizar}>Atualizar</Button>
      </SectionHeader>
      {loading && !data && <Loading />}
      {error && !data && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <div className="grid gap-6">
          <p role="status" className={`rounded-card p-4 font-extrabold ${data.status === 'ok' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
            {data.status === 'ok' ? 'Tudo funcionando' : 'Algo precisa de atenção'}
            <span className="font-medium"> · versão {data.versao}</span>
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <Mini titulo="Banco" estado={!bancoOk ? 'falha' : migracoes ? 'atencao' : 'ok'}
              valor={!bancoOk ? 'Fora do ar' : migracoes ? plural(migracoes, 'atualização pendente', 'atualizações pendentes') : `Conectado · ${data.banco.latencia_ms} ms`} />
            <Mini titulo="Fotos" estado={!data.uploads ? 'nunca' : data.uploads.gravavel ? 'ok' : 'falha'}
              valor={!data.uploads ? '—' : data.uploads.gravavel ? plural(data.uploads.arquivos, 'arquivo', 'arquivos') : 'Sem permissão de gravação'} />
            <Mini titulo="Tarefas" estado={comFalha ? 'falha' : problemas ? 'atencao' : 'ok'}
              valor={problemas ? `${problemas} com atenção` : `${jobs.length} em dia`} />
          </div>

          {avisos.length > 0 && (
            <ul aria-label="Avisos" className="grid gap-2">
              {avisos.map((a) => <li key={a} role="alert" className="rounded-box bg-amber-100 p-3 text-sm font-medium text-amber-800">{a}</li>)}
            </ul>
          )}

          <section aria-labelledby="tarefas" className="rounded-card border border-black/10 bg-white p-5">
            <h3 id="tarefas" className="font-extrabold">Tarefas automáticas</h3>
            <p data-testid="resumo-tarefas" className={`mt-2 rounded-box px-3 py-2 text-sm font-extrabold ${
              problemas === 0 ? 'bg-green-100 text-green-800' : comFalha ? 'bg-accent/10 text-accent' : 'bg-amber-100 text-amber-800'}`}>
              {problemas === 0 ? 'Tudo funcionando' : `${plural(problemas, 'tarefa precisa', 'tarefas precisam')} de atenção`}
            </p>
            <ul className="mt-3 divide-y divide-black/10">
              {jobs.map((j, i) => {
                const est = estados[i];
                const completo = resultadoCompleto(j.ultimo_resultado);
                return (
                  <li key={j.nome} className="py-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <Ponto estado={est} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-baseline gap-x-2">
                          <b className="text-ink">{nomeTarefa(j.nome)}</b>
                          <span className="text-sm text-muted">{frequencia(j.expressao, j.nome)}</span>
                          <span className="sr-only">: {ROTULO_ESTADO[est]}</span>
                          {!j.ativo && <span className="text-xs text-muted">(desligada)</span>}
                        </p>
                        <p className={`mt-0.5 break-words text-sm ${est === 'falha' ? 'text-accent' : 'text-muted'}`}>
                          Última vez: {quando(j.ultima_execucao)} · {resultadoCurto(j)} · Próxima: {quandoProxima(j.proxima_execucao)}
                          {j.atrasado && <> · <b>atrasada</b></>}
                        </p>
                        <details className="mt-1 text-sm">
                          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-brand md:min-h-0">Detalhes</summary>
                          <div className="mt-1 grid gap-1 rounded-box bg-surface p-3 text-muted">
                            <p>{j.descricao}</p>
                            {j.ultimo_erro && <p className="break-words text-accent">Erro: {j.ultimo_erro}</p>}
                            {completo.length > 0 && <ul className="list-disc pl-5">{completo.map((l, k) => <li key={k} className="break-words">{l}</li>)}</ul>}
                            {j.ultima_duracao_ms != null && <p>Duração: {(j.ultima_duracao_ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s</p>}
                            {!!j.falhas_seguidas && <p>{plural(j.falhas_seguidas, 'falha seguida', 'falhas seguidas')}</p>}
                          </div>
                        </details>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="ultimas-sync" className="rounded-card border border-black/10 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="ultimas-sync" className="font-extrabold">Últimas sincronizações</h3>
              <Link to="/gestor/importacao?aba=historico" className="inline-flex min-h-11 items-center text-sm font-extrabold text-brand hover:underline md:min-h-0">
                Ver histórico completo
              </Link>
            </div>
            {syncs.loading && !syncs.data && <Loading className="py-4" />}
            {syncs.error && <ErrorState error={syncs.error} onRetry={syncs.reload} className="py-4" />}
            {syncs.data && syncs.data.importacoes.length === 0 && <p className="py-3 text-sm text-muted">Nenhuma sincronização ainda.</p>}
            <ul className="mt-2 divide-y divide-black/10">
              {syncs.data?.importacoes.slice(0, 5).map((s) => {
                const [texto, est] = STATUS_SYNC[s.status] ?? [s.status, 'nunca'];
                return (
                  <li key={s.id_sincronizacao} className="flex min-w-0 items-start gap-3 py-2.5 text-sm">
                    <Ponto estado={est} />
                    <p className="min-w-0 flex-1 break-words">
                      <b>{TIPO_SYNC[s.tipo] ?? s.tipo}</b>{s.simulado && <span className="text-muted"> (simulação)</span>}
                      <span className="text-muted"> · {quando(s.iniciado_em)} · {texto}{s.com_erro ? ` · ${plural(s.com_erro, 'linha com erro', 'linhas com erro')}` : ''}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
