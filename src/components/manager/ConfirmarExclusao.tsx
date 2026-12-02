import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Button from '../Button';
import { PasswordField } from '../Field';
import Icon from '../Icon';
import Modal from './Modal';
import { useUsuarioOpcional } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { comSenha, mensagemErroExclusao, podeExcluir } from '../../utils/exclusao';

export const TITULO_EXCLUSAO = 'Digite a sua senha para excluir';
/** Quanto tempo o ✓ "Excluído" fica no botão antes de a janela fechar. */
export const TEMPO_EXCLUIDO = 600;

export interface PedidoExclusao {
  /** O que vai ser excluído, em destaque (ex.: Campanha “Verão”). */
  alvo: string;
  /** Consequência, em uma frase (ex.: "Os produtos não são afetados."). */
  descricao?: ReactNode;
  /** Texto do botão (padrão "Excluir"). */
  acao?: string;
  /** Faz o DELETE com o corpo { senha_confirmacao }. */
  excluir: (corpo: { senha_confirmacao: string }) => Promise<unknown>;
  /** Mensagem do aviso depois de excluir. */
  sucesso?: string;
  /** Depois de excluir (ex.: recarregar a lista). */
  depois?: () => void;
}

// Janela única de confirmação de toda exclusão da equipe: pede a senha de quem está logado e manda senha_confirmacao.
// Senha errada (401), sem permissão (403) e em uso (409) aparecem na própria janela, que continua aberta.
export default function ConfirmarExclusao({ alvo, descricao, acao = 'Excluir', excluir, sucesso, depois, onClose }: PedidoExclusao & { onClose: () => void }) {
  const toast = useToast();
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [fase, setFase] = useState<'digitando' | 'excluindo' | 'feito'>('digitando');
  const caixa = useRef<HTMLFormElement>(null);
  const focar = () => caixa.current?.querySelector<HTMLInputElement>('input')?.focus();
  const vivo = useRef(true);
  // Liga de novo a cada montagem: no StrictMode (desenvolvimento) o React monta, desmonta e monta de novo; só desligar
  // na limpeza deixava "vivo" falso para sempre e a janela ficava presa em "Excluindo…".
  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; };
  }, []);
  const fechar = useCallback(() => { if (fase !== 'excluindo') onClose(); }, [fase, onClose]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (fase !== 'digitando') return;
    if (!senha) {
      setErro('Digite a sua senha.');
      focar();
      return;
    }
    setErro('');
    setFase('excluindo');
    try {
      await excluir(comSenha(senha));
      if (!vivo.current) return;
      setSenha(''); // a senha só vive no campo enquanto a janela está aberta; nunca vai para storage nem para log
      setFase('feito');
      setTimeout(() => {
        if (sucesso) toast(sucesso);
        depois?.();
        onClose();
      }, TEMPO_EXCLUIDO);
    } catch (err) {
      if (!vivo.current) return;
      setFase('digitando');
      setErro(mensagemErroExclusao(err));
      setSenha('');
      setTimeout(focar, 0);
    }
  };

  return (
    <Modal title={TITULO_EXCLUSAO} onClose={fechar}>
      <form ref={caixa} onSubmit={enviar} noValidate>
        <p className="font-extrabold text-ink">{alvo}</p>
        {descricao && <p className="mt-1 text-sm text-muted">{descricao}</p>}
        <p className="mt-3 text-sm text-muted">Por segurança, toda exclusão pede a senha de quem está usando o sistema.</p>
        <PasswordField label="Sua senha" autoFocus autoComplete="current-password" value={senha} error={erro}
          disabled={fase !== 'digitando'} onChange={(e) => { setSenha(e.target.value); if (erro) setErro(''); }} />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={fechar} disabled={fase === 'excluindo'}>Cancelar</Button>
          <Button type="submit" variant="accent" className="inline-flex min-h-11 items-center gap-1.5" disabled={fase !== 'digitando'} aria-busy={fase === 'excluindo'}>
            {fase === 'feito' ? <><Icon name="check" className="h-5 w-5" />Excluído</> : fase === 'excluindo' ? 'Excluindo…' : acao}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Estado da janela numa tela: `pedir({...})` abre; `janela` vai no JSX; `pode` diz se mostra os botões de excluir. */
export function useExclusao() {
  const usuario = useUsuarioOpcional();
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);
  const fechar = useCallback(() => setPedido(null), []);
  return {
    pode: podeExcluir(usuario),
    pedir: setPedido as (p: PedidoExclusao) => void,
    janela: pedido ? <ConfirmarExclusao {...pedido} onClose={fechar} /> : null,
  };
}
