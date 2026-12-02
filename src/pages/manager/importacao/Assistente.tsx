import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { api, ApiError, baixarArquivo, enviarComProgresso, errorMessage } from '../../../api/client';
import type { EnvioComProgresso } from '../../../api/client';
import Button from '../../../components/Button';
import Icon from '../../../components/Icon';
import Toggle from '../../../components/manager/Toggle';
import { ErrorState, FormError, Loading } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { formatDateTime } from '../../../utils/format';
import { formatarTamanho, totalPendencias } from '../../../utils/importacao';
import type { ImportacaoCompleta, Paginacao } from '../../../types';
import Confirmar from './Confirmar';
import Pendencias from './Pendencias';
import Previa from './Previa';

export { STATUS_IMPORTACAO } from './comum';


export const LIMITE_ZIP = 200 * 1024 * 1024;
export const LIMITE_PLANILHA = 10 * 1024 * 1024; // contrato final: planilha até 10 MB e 20.000 linhas

const PASSOS = ['Enviar', 'Conferir', 'Ajustar', 'Concluir'] as const;
type Passo = 1 | 2 | 3 | 4;


interface Props {
  /** Lote aberto pelo Histórico ("Abrir"). */
  idInicial?: number | null;
  /** Intervalo da consulta do andamento (2 s; menor nos testes). */
  intervaloMs?: number;
}

// Aba "Importar": assistente em 4 passos (enviar, prévia, pendências e confirmar). Nada é gravado antes do passo 4.
export default function Assistente({ idInicial = null, intervaloMs = 2000 }: Props) {
  const toast = useToast();
  const [estado, setEstado] = useState<ImportacaoCompleta | null>(null);
  const [passo, setPasso] = useState<Passo>(1);
  const [anterior, setAnterior] = useState<ImportacaoCompleta | null>(null);
  const [verificando, setVerificando] = useState(true);
  const [erroAbrir, setErroAbrir] = useState<ApiError | null>(null);
  const [descartando, setDescartando] = useState(false);

  const abrir = (e: ImportacaoCompleta) => {
    setEstado(e);
    setAnterior(null);
    setPasso(e.status === 'previa' ? 2 : 4);
  };

  // Ao abrir a tela: um lote em andamento vai direto para o progresso; um lote em prévia pode ser retomado ou descartado.
  useEffect(() => {
    let vivo = true;
    setVerificando(true);
    setErroAbrir(null);
    const carregar = idInicial
      ? api.get<ImportacaoCompleta>(`/importacoes/${idInicial}`).then((e) => vivo && abrir(e))
      : api.get<{ importacoes?: ImportacaoCompleta[]; itens?: ImportacaoCompleta[]; paginacao?: Paginacao }>('/importacoes', { pagina: 1, limite: 10 })
        .then(async (r) => {
          const lista = r.importacoes ?? r.itens ?? [];
          const andamento = lista.find((i) => i.status === 'processando');
          const emPrevia = lista.find((i) => i.status === 'previa');
          const alvo = andamento ?? emPrevia;
          if (!alvo || !vivo) return;
          // A lista pode vir resumida: o estado completo vem de GET /importacoes/:id.
          const completo = await api.get<ImportacaoCompleta>(`/importacoes/${alvo.id_importacao}`);
          if (!vivo) return;
          if (completo.status === 'processando') abrir(completo);
          else if (completo.status === 'previa') setAnterior(completo);
        });
    carregar
      .catch((e) => {
        // Sem conseguir consultar o histórico, o assistente ainda funciona (começa do passo 1). Abrir um lote específico mostra o erro.
        if (vivo && idInicial) setErroAbrir(e instanceof ApiError ? e : new ApiError(0, errorMessage(e), 'ERRO'));
      })
      .finally(() => vivo && setVerificando(false));
    return () => { vivo = false; };
  }, [idInicial]);

  const recomecar = () => {
    setEstado(null);
    setPasso(1);
  };

  const descartar = async (alvo: ImportacaoCompleta) => {
    setDescartando(true);
    try {
      await api.post(`/importacoes/${alvo.id_importacao}/cancelar`);
      toast('Análise descartada. Nada foi gravado.');
      setAnterior(null);
      if (estado?.id_importacao === alvo.id_importacao) recomecar();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDescartando(false);
    }
  };

  if (verificando) return <Loading label="Verificando importações anteriores..." />;
  if (erroAbrir) return <ErrorState error={erroAbrir} />;

  return (
    <div className="space-y-6">
      <Indicador passo={passo} />

      {anterior && !estado && (
        <div role="region" aria-label="Análise anterior" className="rounded-card border border-brand/30 bg-brand/5 p-5">
          <p className="font-extrabold">Você tem uma análise que ainda não foi importada</p>
          <p className="mt-1 text-sm text-muted">
            Começou em {formatDateTime(anterior.criado_em)}: {anterior.resumo?.linhas ?? 0} linhas, {anterior.resumo?.novos ?? 0} produtos novos e {anterior.resumo?.atualizados ?? 0} atualizados.
            Nada foi gravado ainda.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => abrir(anterior)}>Continuar a análise anterior</Button>
            <Button variant="ghost" disabled={descartando} onClick={() => descartar(anterior)}>{descartando ? 'Descartando...' : 'Descartar'}</Button>
          </div>
        </div>
      )}

      {passo === 1 && <Enviar onAnalisado={(e) => { setAnterior(null); setEstado(e); setPasso(2); }} />}
      {passo === 2 && estado && (
        <Previa estado={estado} onAtualizado={setEstado}
          onDescartar={() => descartar(estado)} descartando={descartando}
          onAvancar={() => setPasso(totalPendencias(estado) > 0 ? 3 : 4)} />
      )}
      {passo === 3 && estado && (
        <Pendencias estado={estado} onAtualizado={setEstado} onVoltar={() => setPasso(2)} onAvancar={() => setPasso(4)} />
      )}
      {passo === 4 && estado && (
        <Confirmar estado={estado} onAtualizado={setEstado} intervaloMs={intervaloMs}
          onVoltar={estado.status === 'previa' ? () => setPasso(totalPendencias(estado) > 0 ? 3 : 2) : undefined}
          onNova={recomecar} />
      )}
    </div>
  );
}

function Indicador({ passo }: { passo: Passo }) {
  return (
    <nav aria-label="Passos da importação">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PASSOS.map((p, i) => {
          const n = (i + 1) as Passo;
          const atual = n === passo;
          const feito = n < passo;
          return (
            <li key={p} aria-current={atual ? 'step' : undefined}
              className={`flex items-center gap-2 rounded-card border px-3 py-2 text-sm ${atual ? 'border-brand bg-brand/5 font-extrabold text-ink' : feito ? 'border-black/10 bg-white text-ink' : 'border-black/10 bg-white text-muted'}`}>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${atual ? 'bg-brand text-white' : feito ? 'bg-green-100 text-green-800' : 'bg-surface text-muted'}`}>
                {feito ? <Icon name="check" className="h-4 w-4" /> : n}
              </span>
              <span className="min-w-0">{p}{feito && <span className="sr-only"> (feito)</span>}</span>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((passo - 1) / (PASSOS.length - 1)) * 100}%` }} />
      </div>
    </nav>
  );
}

// ---------- Passo 1: enviar a planilha e o ZIP ----------

function AreaArquivo({ titulo, dica, aceitar, arquivo, erro, onEscolher, desabilitado }: {
  titulo: string; dica: string; aceitar: string; arquivo: File | null; erro?: string; onEscolher: (f: File | null) => void; desabilitado: boolean;
}) {
  const [arrastando, setArrastando] = useState(false);
  const soltar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setArrastando(false);
    if (!desabilitado) onEscolher(e.dataTransfer.files?.[0] ?? null);
  };
  return (
    <div className="min-w-0">
      <label onDragOver={(e) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={soltar}
        className={`grid min-h-44 cursor-pointer place-items-center gap-2 rounded-card border-2 border-dashed p-6 text-center transition ${arrastando ? 'border-brand bg-brand/10' : erro ? 'border-accent/50' : 'border-brand/30 hover:bg-brand/5'}`}>
        <Icon name={arquivo ? 'check' : 'upload'} className="h-8 w-8 text-brand" />
        <span className="font-extrabold">{titulo}</span>
        {arquivo ? (
          <span className="break-all text-sm"><b>{arquivo.name}</b> · {formatarTamanho(arquivo.size)}</span>
        ) : (
          <span className="text-sm text-muted">Arraste o arquivo para cá ou clique para escolher.</span>
        )}
        <span className="text-xs text-muted">{dica}</span>
        <input type="file" accept={aceitar} disabled={desabilitado} aria-label={titulo} className="sr-only"
          onChange={(e) => { onEscolher(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      </label>
      {arquivo && !desabilitado && (
        <button type="button" onClick={() => onEscolher(null)} className="mt-1 text-sm font-medium text-muted underline hover:text-ink">Tirar este arquivo</button>
      )}
      {erro && <small role="alert" className="block text-accent">{erro}</small>}
    </div>
  );
}

function Enviar({ onAnalisado }: { onAnalisado: (e: ImportacaoCompleta) => void }) {
  const toast = useToast();
  const [planilha, setPlanilha] = useState<File | null>(null);
  const [zip, setZip] = useState<File | null>(null);
  const [substituir, setSubstituir] = useState(false);
  const [erros, setErros] = useState<{ planilha?: string; zip?: string }>({});
  const [erroGeral, setErroGeral] = useState('');
  const [progresso, setProgresso] = useState<number | null>(null);
  const envio = useRef<EnvioComProgresso<ImportacaoCompleta> | null>(null);
  const enviando = progresso !== null;

  useEffect(() => () => envio.current?.cancelar(), []);

  const escolherPlanilha = (f: File | null) => {
    setErroGeral('');
    if (f && !/\.(xlsx|csv)$/i.test(f.name)) { setPlanilha(null); setErros((e) => ({ ...e, planilha: 'Use uma planilha .xlsx ou um arquivo .csv. Se for .xls, salve como .xlsx antes.' })); return; }
    if (f && f.size > LIMITE_PLANILHA) { setPlanilha(null); setErros((e) => ({ ...e, planilha: 'A planilha deve ter até 10 MB.' })); return; }
    setErros((e) => ({ ...e, planilha: undefined }));
    setPlanilha(f);
  };
  const escolherZip = (f: File | null) => {
    setErroGeral('');
    if (f && !/\.zip$/i.test(f.name)) { setZip(null); setErros((e) => ({ ...e, zip: 'As fotos precisam estar num arquivo .zip.' })); return; }
    if (f && f.size > LIMITE_ZIP) { setZip(null); setErros((e) => ({ ...e, zip: 'O ZIP deve ter até 200 MB. Divida as fotos em mais de um ZIP e envie o resto depois em Produtos > Fotos em lote.' })); return; }
    setErros((e) => ({ ...e, zip: undefined }));
    setZip(f);
  };

  const baixarModelo = async (tipo: 'completo' | 'estoque') => {
    try {
      await baixarArquivo(`/importacoes/modelos/${tipo}.xlsx`, tipo === 'completo' ? 'modelo-planilha-completa.xlsx' : 'modelo-planilha-estoque.xlsx');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const analisar = async () => {
    if (!planilha) { setErros((e) => ({ ...e, planilha: 'Escolha a planilha (.xlsx ou .csv).' })); return; }
    setErroGeral('');
    const fd = new FormData();
    fd.append('planilha', planilha);
    if (zip) fd.append('zip', zip);
    fd.append('substituir_fotos', substituir ? 'true' : 'false');
    setProgresso(0);
    envio.current = enviarComProgresso<ImportacaoCompleta>('/importacoes/previa', fd, setProgresso);
    try {
      const r = await envio.current.promessa;
      envio.current = null;
      setProgresso(null);
      onAnalisado(r);
    } catch (e) {
      envio.current = null;
      setProgresso(null);
      if (e instanceof ApiError && e.codigo === 'CANCELADO') { toast('Envio cancelado. Nada foi gravado.'); return; }
      setErroGeral(errorMessage(e));
    }
  };

  const pct = Math.round((progresso ?? 0) * 100);
  return (
    <section aria-labelledby="titulo-enviar" className="rounded-card border border-black/10 bg-white p-5">
      <h3 id="titulo-enviar" className="text-lg font-extrabold">1. Enviar</h3>
      <p className="mt-1 text-sm text-muted">
        A planilha traz os dados dos produtos (código, nome, fabricante, categoria, descrição, código de barras...). O ZIP traz as fotos:
        cada foto com o código do produto (SKU) ou o código de barras no nome, por exemplo <b>110606.jpg</b> ou <b>7896007554560.jpg</b>.
        Nada é gravado agora: primeiro você confere a prévia.
      </p>
      <FormError message={erroGeral} />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <AreaArquivo titulo="Planilha (.xlsx ou .csv)" dica="Obrigatória · até 10 MB" aceitar=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          arquivo={planilha} erro={erros.planilha} onEscolher={escolherPlanilha} desabilitado={enviando} />
        <AreaArquivo titulo="Fotos (.zip) - opcional" dica="Até 200 MB · JPEG, PNG ou WEBP" aceitar=".zip,application/zip"
          arquivo={zip} erro={erros.zip} onEscolher={escolherZip} desabilitado={enviando} />
      </div>
      <div className="mt-4 flex items-start gap-3 text-sm">
        <Toggle checked={substituir} label="Substituir fotos que já existem" onChange={setSubstituir} />
        <span><b>Substituir fotos que já existem</b><span className="block text-muted">Desligado: produtos que já têm foto ficam com a foto atual.</span></span>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <button type="button" onClick={() => baixarModelo('completo')} className="inline-flex min-h-11 items-center gap-1 font-medium text-brand underline md:min-h-0">
          <Icon name="download" className="h-4 w-4" />Baixar modelo de planilha completa
        </button>
        <button type="button" onClick={() => baixarModelo('estoque')} className="inline-flex min-h-11 items-center gap-1 font-medium text-brand underline md:min-h-0">
          <Icon name="download" className="h-4 w-4" />Baixar modelo de estoque
        </button>
      </div>

      {enviando ? (
        <div className="mt-5" role="status">
          <div className="mb-1 flex justify-between text-sm">
            <span>{pct < 100 ? `Enviando os arquivos... ${pct}%` : 'Arquivos enviados. Analisando, isso pode levar alguns minutos...'}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label="Envio dos arquivos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => envio.current?.cancelar()}>Cancelar envio</Button>
        </div>
      ) : (
        <Button type="button" variant="primary" onClick={analisar} disabled={!planilha} className="mt-5 w-full disabled:opacity-50 sm:w-auto">
          Analisar arquivos
        </Button>
      )}
    </section>
  );
}
