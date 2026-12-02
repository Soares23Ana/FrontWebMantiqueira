import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, errorMessage } from '../../../api/client';
import Button from '../../../components/Button';
import Icon from '../../../components/Icon';
import Modal from '../../../components/manager/Modal';
import { FormError } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { formatDateTime } from '../../../utils/format';
import { ETAPA_PROGRESSO, marcasCriadas, textoMarcasNovas, totalPendencias } from '../../../utils/importacao';
import type { ImportacaoCompleta, ResultadoDesfazer } from '../../../types';
import { useManager } from '../ManagerLayout';
import { AvisosImportacao, baixarRelatorio, CartaoNumero, PERGUNTA_CATEGORIA, PerguntaCategoria, Rodape } from './comum';
import { palavra, plural } from '../../../utils/plural';

interface Props {
  estado: ImportacaoCompleta;
  onAtualizado: (e: ImportacaoCompleta) => void;
  intervaloMs: number;
  /** Só enquanto o lote está em prévia. */
  onVoltar?: () => void;
  onNova: () => void;
}

// Mensagem do 409 (importação em andamento, já confirmada, não dá para desfazer...): o motivo vem da API.
const motivo409 = (e: unknown, padrao: string) => (e instanceof ApiError && e.status === 409 ? e.message || padrao : errorMessage(e));

// Passo 4: resumo final, "Importar agora", andamento (consulta a cada 2 s) e o resultado, com "Desfazer".
export default function Confirmar({ estado, onAtualizado, intervaloMs, onVoltar, onNova }: Props) {
  const toast = useToast();
  const { refreshCounters } = useManager();
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState('');
  const [falhaConsulta, setFalhaConsulta] = useState(false);
  const [desfazerAberto, setDesfazerAberto] = useState(false);
  // 422 CATEGORIA_AMBIGUA: a coluna CATEGORIA precisa de resposta antes de importar.
  const [ambigua, setAmbigua] = useState(false);
  const precisaResponder = estado.interpretacao_categoria === 'ambigua' || ambigua;
  const id = estado.id_importacao;
  const r = estado.resumo;

  // Enquanto processa, consulta o andamento. Uma falha de rede não para a consulta: tenta de novo no próximo ciclo.
  useEffect(() => {
    if (estado.status !== 'processando') return;
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const novo = await api.get<ImportacaoCompleta>(`/importacoes/${id}`);
        if (!vivo) return;
        setFalhaConsulta(false);
        onAtualizado(novo);
        if (novo.status !== 'processando') refreshCounters();
      } catch {
        if (vivo) { setFalhaConsulta(true); onAtualizado({ ...estado }); }
      }
    }, intervaloMs);
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, intervaloMs]);

  const confirmar = async () => {
    setConfirmando(true);
    setErro('');
    try {
      await api.post(`/importacoes/${id}/confirmar`);
      onAtualizado({ ...estado, status: 'processando', progresso: estado.progresso ?? { etapa: null, feito: 0, total: 0 } });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && e.codigo === 'CATEGORIA_AMBIGUA') setAmbigua(true);
      else setErro(motivo409(e, 'Esta importação não pode ser confirmada agora.'));
    } finally {
      setConfirmando(false);
    }
  };

  const relatorio = async () => {
    try { await baixarRelatorio(id); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  if (estado.status === 'previa') {
    const pend = totalPendencias(estado);
    return (
      <section aria-labelledby="titulo-confirmar" className="space-y-5 rounded-card border border-black/10 bg-white p-5">
        <div>
          <h3 id="titulo-confirmar" className="text-lg font-extrabold">4. Concluir</h3>
          <p className="mt-1 text-sm text-muted">Ao confirmar, o site grava os produtos e as fotos. A planilha manda: o que estiver preenchido substitui; o que estiver vazio não apaga nada.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CartaoNumero valor={r?.novos} texto="produtos novos" />
          <CartaoNumero valor={r?.atualizados} texto="atualizados" />
          <CartaoNumero valor={r?.fotos?.casadas} texto="fotos novas" tom="ok" />
          <CartaoNumero valor={r?.com_erro} texto="linhas com problema (não entram)" tom="erro" />
        </div>
        {textoMarcasNovas(r) && <p className="text-sm text-muted">{textoMarcasNovas(r)}.</p>}
        {precisaResponder && (
          <PerguntaCategoria estado={estado} pergunta={PERGUNTA_CATEGORIA}
            onAtualizado={(novo) => { setAmbigua(novo.interpretacao_categoria === 'ambigua'); onAtualizado(novo); }} />
        )}
        {pend > 0 && (
          <p className="rounded-box bg-amber-50 p-3 text-sm text-amber-800">
            Ainda {pend === 1 ? 'há 1 pendência' : `há ${plural(pend, 'pendência', 'pendências')}`}. Tudo bem: os produtos entram assim mesmo, e os que ficarem sem categoria aparecem avisados no painel.
          </p>
        )}
        {!!r?.produtos_sem_estoque_inicial && (
          <p className="text-sm text-muted">{r.produtos_sem_estoque_inicial === 1 ? '1 produto novo entra' : `${plural(r.produtos_sem_estoque_inicial, 'produto novo', 'produtos novos')} entram`} sem estoque (indisponíveis) até a planilha de estoque.</p>
        )}
        <FormError message={erro} />
        <Rodape>
          {onVoltar ? <Button variant="ghost" onClick={onVoltar}>Voltar</Button> : <span />}
          <Button variant="accent" disabled={confirmando || precisaResponder} title={precisaResponder ? 'Responda a pergunta sobre a coluna CATEGORIA' : undefined}
            onClick={confirmar}>{confirmando ? 'Enviando...' : 'Importar agora'}</Button>
        </Rodape>
      </section>
    );
  }

  if (estado.status === 'processando') {
    const pr = estado.progresso;
    const pct = pr && pr.total > 0 ? Math.min(100, Math.round((pr.feito / pr.total) * 100)) : 0;
    return (
      <section aria-labelledby="titulo-andamento" className="space-y-4 rounded-card border border-black/10 bg-white p-5">
        <h3 id="titulo-andamento" className="text-lg font-extrabold">Importando...</h3>
        <div role="status">
          <p className="text-sm">
            {pr?.etapa ? ETAPA_PROGRESSO[pr.etapa] ?? pr.etapa : 'Preparando'}{pr && pr.total > 0 ? `: ${pr.feito} de ${pr.total}` : '...'}
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label="Andamento da importação"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <p className="rounded-box bg-brand/5 p-3 text-sm font-medium">Pode sair desta tela, a importação continua. O resultado fica no Histórico.</p>
        {falhaConsulta && <p className="text-sm text-amber-800">Não conseguimos consultar o andamento agora. Tentando de novo...</p>}
      </section>
    );
  }

  return (
    <section aria-labelledby="titulo-resultado" className="space-y-5 rounded-card border border-black/10 bg-white p-5">
      {estado.status === 'concluida' && (
        <div className="rounded-card bg-green-50 p-4 text-green-800">
          <h3 id="titulo-resultado" className="text-lg font-extrabold"><Icon name="check" className="mr-1 inline h-5 w-5 align-text-bottom" />Importação concluída</h3>
          {estado.concluido_em && <p className="text-sm">Terminou em {formatDateTime(estado.concluido_em)}.</p>}
        </div>
      )}
      {estado.status === 'falha' && (
        <div role="alert" className="rounded-card bg-accent/10 p-4 text-accent">
          <h3 id="titulo-resultado" className="text-lg font-extrabold">A importação não terminou</h3>
          {estado.mensagem && <p className="text-sm font-medium">{estado.mensagem}</p>}
          <p className="text-sm text-ink">Baixe o relatório para ver o que aconteceu. Você pode corrigir a planilha e começar de novo.</p>
        </div>
      )}
      {estado.status === 'desfeita' && (
        <div className="rounded-card bg-surface p-4">
          <h3 id="titulo-resultado" className="text-lg font-extrabold">Importação desfeita</h3>
          <p className="text-sm text-muted">Os dados do catálogo voltaram ao que eram{estado.desfeito_em ? ` (em ${formatDateTime(estado.desfeito_em)})` : ''}. O estoque não foi alterado.</p>
          {estado.resultado && <ResultadoDoDesfazer r={estado.resultado} />}
        </div>
      )}
      {estado.status === 'cancelada' && (
        <div className="rounded-card bg-surface p-4">
          <h3 id="titulo-resultado" className="text-lg font-extrabold">Análise descartada</h3>
          <p className="text-sm text-muted">Nada foi gravado.</p>
        </div>
      )}

      {(estado.status === 'concluida' || estado.status === 'falha') && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CartaoNumero valor={r?.novos} texto="produtos novos" />
          <CartaoNumero valor={r?.atualizados} texto="atualizados" />
          <CartaoNumero valor={r?.fotos?.casadas} texto="fotos colocadas" tom="ok" />
          <CartaoNumero valor={r?.fotos?.produtos_sem_foto_apos} texto="produtos sem foto" tom="aviso" />
          {marcasCriadas(r).total > 0 && <CartaoNumero valor={marcasCriadas(r).total} texto="marcas criadas" />}
          {!!r?.categorias_criadas && <CartaoNumero valor={r.categorias_criadas} texto="categorias criadas" />}
          {!!r?.fotos?.grande_demais && <CartaoNumero valor={r.fotos.grande_demais} texto="fotos grandes demais (mais de 5 MB, não entraram)" tom="aviso" />}
        </div>
      )}
      <AvisosImportacao estado={estado} />

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
        {estado.status === 'concluida' && (
          <>
            <Link to="/gestor/produtos?atencao=sem_foto" className="inline-flex min-h-11 items-center text-brand underline md:min-h-0">Ver produtos sem foto</Link>
            <Link to="/gestor/produtos?atencao=sem_categoria" className="inline-flex min-h-11 items-center text-brand underline md:min-h-0">Ver produtos sem categoria</Link>
          </>
        )}
        <button type="button" onClick={relatorio} className="inline-flex min-h-11 items-center gap-1 text-brand underline md:min-h-0">
          <Icon name="download" className="h-4 w-4" />Baixar relatório
        </button>
      </div>

      <Rodape>
        {estado.pode_desfazer ? (
          <Button variant="ghost" onClick={() => setDesfazerAberto(true)}>Desfazer esta importação</Button>
        ) : <span />}
        <Button variant="primary" onClick={onNova}>Fazer outra importação</Button>
      </Rodape>

      {desfazerAberto && (
        <Desfazer id={id} onFechar={() => setDesfazerAberto(false)}
          onDesfeito={(novo) => { setDesfazerAberto(false); onAtualizado(novo); refreshCounters(); toast('Importação desfeita.'); }} />
      )}
    </section>
  );
}

function ResultadoDoDesfazer({ r }: { r: ResultadoDesfazer }) {
  return (
    <div className="mt-3 space-y-2">
      <ul aria-label="Resultado do desfazer" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <li className="rounded-box bg-white p-3"><b className="block text-2xl text-brand">{r.restaurados}</b><span className="text-sm">{palavra(r.restaurados, 'produto restaurado', 'produtos restaurados')}</span></li>
        <li className="rounded-box bg-white p-3"><b className="block text-2xl text-brand">{r.removidos}</b><span className="text-sm">{palavra(r.removidos, 'produto removido', 'produtos removidos')}</span></li>
        <li className="rounded-box bg-white p-3"><b className="block text-2xl text-brand">{r.desativados_com_pedido.length}</b><span className="text-sm">{palavra(r.desativados_com_pedido.length, 'desativado por já ter pedido', 'desativados por já terem pedido')}</span></li>
        {r.fotos_apagadas !== undefined && (
          <li className="rounded-box bg-white p-3"><b className="block text-2xl text-brand">{r.fotos_apagadas}</b><span className="text-sm">{palavra(r.fotos_apagadas, 'foto apagada', 'fotos apagadas')}</span></li>
        )}
      </ul>
      {r.desativados_com_pedido.length > 0 && <p className="text-sm text-muted">Desativados (SKU): {r.desativados_com_pedido.join(', ')}.</p>}
      {r.fotos_apagadas === undefined && <p className="text-sm text-muted">As fotos gravadas por esta importação que nenhum produto usa mais foram apagadas.</p>}
      {r.avisos.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {r.avisos.map((a, i) => <li key={i} className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800">{a}</li>)}
        </ul>
      )}
    </div>
  );
}

function Desfazer({ id, onFechar, onDesfeito }: { id: number; onFechar: () => void; onDesfeito: (e: ImportacaoCompleta) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const desfazer = async () => {
    setEnviando(true);
    setErro('');
    try {
      // A resposta é o estado do lote mais o bloco "resultado" (só existe nesta resposta).
      const resp = await api.post<ImportacaoCompleta | undefined>(`/importacoes/${id}/desfazer`);
      onDesfeito(resp?.status ? resp : { ...(await api.get<ImportacaoCompleta>(`/importacoes/${id}`)), resultado: resp?.resultado });
    } catch (e) {
      setErro(motivo409(e, 'Esta importação não pode ser desfeita.'));
      setEnviando(false);
    }
  };
  return (
    <Modal title="Desfazer esta importação?" onClose={onFechar}>
      <p className="text-ink">Volta os dados do catálogo e remove produtos e fotos criados por ela. O estoque não é alterado.</p>
      <FormError message={erro} />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onFechar}>Cancelar</Button>
        <Button variant="accent" disabled={enviando} onClick={desfazer}>{enviando ? 'Desfazendo...' : 'Sim, desfazer'}</Button>
      </div>
    </Modal>
  );
}
