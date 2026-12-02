import { useState } from 'react';
import { api, ApiError, errorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type { AvisoCliente } from '../../types';
import { abrirEmNovaAba } from '../../utils/whatsapp';
import Button from '../Button';

export const SEM_TELEFONE = 'Este cliente não tem um telefone de WhatsApp válido no cadastro. Corrija o telefone em Clientes ou avise por outro meio (a notificação no site já foi criada).';

/**
 * Pede à API a mensagem pronta (POST /pedidos/:id/avisar-cliente) e abre o WhatsApp do cliente em nova aba,
 * como o "Enviar pelo WhatsApp" do link de nova senha. A API marca o pedido como "cliente avisado".
 */
export function useAvisarCliente(aoAvisar?: () => void) {
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const avisar = async (idPedido: number) => {
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post<AvisoCliente>(`/pedidos/${idPedido}/avisar-cliente`);
      abrirEmNovaAba(r.link);
      toast('WhatsApp do cliente aberto com a mensagem pronta. Confira e envie.');
      aoAvisar?.();
      return true;
    } catch (e) {
      setErro(e instanceof ApiError && e.status === 422 ? SEM_TELEFONE : errorMessage(e));
      return false;
    } finally {
      setEnviando(false);
    }
  };

  return { avisar, enviando, erro };
}

/** Selo do pedido: "Cliente avisado" ou "Cliente ainda não avisado". Sem o campo (API antiga), não mostra nada. */
export function ClienteAvisadoBadge({ avisado }: { avisado: boolean | undefined }) {
  if (avisado === undefined) return null;
  return avisado
    ? <span className="inline-block whitespace-nowrap rounded-pill bg-green-100 px-2 py-0.5 text-xs font-extrabold text-green-800">Cliente avisado</span>
    : <span className="inline-block whitespace-nowrap rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-800">Cliente ainda não avisado</span>;
}

/** Etiqueta "Parado": pedido sem andar há mais horas do que a configuração permite. */
export function ParadoBadge({ parado }: { parado: boolean | undefined }) {
  if (!parado) return null;
  return <span className="inline-block whitespace-nowrap rounded-pill bg-accent/10 px-2 py-0.5 text-xs font-extrabold text-accent">Parado</span>;
}

interface PromptProps {
  idPedido: number;
  /** Texto da mudança que acabou de acontecer (ex.: "Pedido #12: Em Separação."). */
  titulo: string;
  onAvisado?: () => void;
  onFechar: () => void;
}

/** Caixa mostrada depois de avançar ou cancelar: "Avisar o cliente no WhatsApp?". */
export function AvisarClientePrompt({ idPedido, titulo, onAvisado, onFechar }: PromptProps) {
  const { avisar, enviando, erro } = useAvisarCliente(onAvisado);
  return (
    <div role="region" aria-label="Avisar o cliente" className="mt-4 rounded-card border border-green-600/40 bg-green-50 p-4">
      <p className="text-sm text-green-800">{titulo}</p>
      <p className="mt-1 font-extrabold">Avisar o cliente no WhatsApp?</p>
      <p className="text-sm text-muted">Abre o WhatsApp do cliente com a mensagem pronta. O aviso no site (Minha conta) já foi criado.</p>
      {erro && <p role="alert" className="mt-2 rounded-box bg-accent/10 p-2 text-sm font-medium text-accent">{erro}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={enviando} onClick={async () => { if (await avisar(idPedido)) onFechar(); }}
          className="min-h-11 rounded-cta bg-green-600 px-4 py-2 text-sm font-extrabold text-white transition hover:brightness-110 disabled:opacity-50">
          {enviando ? 'Abrindo...' : 'Avisar no WhatsApp'}
        </button>
        <Button type="button" variant="ghost" className="min-h-11 px-4 py-2 text-sm" onClick={onFechar}>Agora não</Button>
      </div>
    </div>
  );
}
