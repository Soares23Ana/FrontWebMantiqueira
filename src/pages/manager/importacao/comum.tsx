import { useState } from 'react';
import type { ReactNode } from 'react';
import { api, baixarArquivo, errorMessage } from '../../../api/client';
import Button from '../../../components/Button';
import { FormError, Loading } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { textoDoAviso } from '../../../utils/importacao';
import type { ImportacaoCompleta, StatusImportacaoCompleta } from '../../../types';

// Peças compartilhadas pelos passos do assistente de importação e pelo histórico.

export const STATUS_IMPORTACAO: Record<StatusImportacaoCompleta, { texto: string; estilo: string }> = {
  previa: { texto: 'Em análise (nada gravado)', estilo: 'bg-brand/10 text-brand' },
  processando: { texto: 'Importando', estilo: 'bg-amber-100 text-amber-800' },
  concluida: { texto: 'Concluída', estilo: 'bg-green-100 text-green-800' },
  falha: { texto: 'Falhou', estilo: 'bg-accent/10 text-accent' },
  cancelada: { texto: 'Descartada', estilo: 'bg-surface text-muted' },
  desfeita: { texto: 'Desfeita', estilo: 'bg-surface text-muted' },
};

/** Depois de mudar algo na análise (reanalisar), lê de novo o estado completo do lote. */
export async function reanalisar(id: number, body: Record<string, unknown> = {}): Promise<ImportacaoCompleta> {
  await api.post(`/importacoes/${id}/reanalisar`, body);
  return api.get<ImportacaoCompleta>(`/importacoes/${id}`);
}

export const PERGUNTA_CATEGORIA = 'A coluna CATEGORIA é a do sistema da empresa ou a do site?';

export const baixarRelatorio = (id: number) => baixarArquivo(`/importacoes/${id}/relatorio.csv`, `importacao-${id}-relatorio.csv`);

// ---------- Peças usadas pelos passos 2 a 4 ----------

export function CartaoNumero({ valor, texto, tom = 'normal' }: { valor: number | undefined; texto: string; tom?: 'normal' | 'aviso' | 'erro' | 'ok' }) {
  const estilo = tom === 'erro' && valor ? 'border-accent/30 bg-accent/5 text-accent' : tom === 'aviso' && valor ? 'border-amber-300 bg-amber-50 text-amber-800'
    : tom === 'ok' && valor ? 'border-green-200 bg-green-50 text-green-800' : 'border-black/10 bg-white text-brand';
  return (
    <div className={`rounded-card border p-4 ${estilo}`}>
      <p className="text-3xl font-extrabold">{valor ?? 0}</p>
      <p className="mt-1 text-sm text-ink">{texto}</p>
    </div>
  );
}

export function AvisosImportacao({ estado }: { estado: ImportacaoCompleta }) {
  if (!estado.avisos?.length) return null;
  return (
    <div>
      <h4 className="mb-2 font-extrabold text-amber-700">Avisos</h4>
      <ul className="grid gap-1 text-sm">
        {estado.avisos.map((a, i) => <li key={i} className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800">{textoDoAviso(a)}</li>)}
      </ul>
    </div>
  );
}

/**
 * Pergunta da coluna CATEGORIA sozinha (interpretacao_categoria "ambigua"): na prévia e também no passo de confirmar,
 * porque POST /confirmar devolve 422 CATEGORIA_AMBIGUA enquanto ela não for respondida.
 */
export function PerguntaCategoria({ estado, onAtualizado, pergunta }: { estado: ImportacaoCompleta; onAtualizado: (e: ImportacaoCompleta) => void; pergunta: string }) {
  const toast = useToast();
  const [reanalisando, setReanalisando] = useState(false);
  const [erro, setErro] = useState('');
  const escolher = async (como: 'erp' | 'site') => {
    setReanalisando(true);
    setErro('');
    try {
      onAtualizado(await reanalisar(estado.id_importacao, { categoria_como: como }));
      toast('Prévia atualizada.');
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setReanalisando(false);
    }
  };
  return (
    <div role="region" aria-label="Pergunta sobre a coluna CATEGORIA" className="rounded-card border border-amber-300 bg-amber-50 p-4">
      <p className="font-extrabold text-amber-800">{pergunta}</p>
      <p className="mt-1 text-sm text-ink">
        Do sistema da empresa: são os nomes internos (ex.: “HIG. PESSOAL”), que o site traduz pelas traduções do sistema da empresa.
        Do site: são as categorias que aparecem na loja (ex.: “Higiene e beleza”).
      </p>
      <FormError message={erro} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={reanalisando} onClick={() => escolher('erp')}>Do sistema da empresa</Button>
        <Button variant="primary" disabled={reanalisando} onClick={() => escolher('site')}>Do site</Button>
      </div>
      {reanalisando && <Loading label="Refazendo a prévia..." className="py-3" />}
    </div>
  );
}

export function Rodape({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">{children}</div>;
}
