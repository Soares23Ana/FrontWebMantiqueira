import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useToast } from '../context/ToastContext';
import { ajustarQuantidade } from '../utils/quantidade';

interface Props {
  value: number;
  multiplo: number;
  onChange: (quantidade: number) => void;
  label?: string;
  className?: string;
}

// Campo de quantidade livre: enquanto a pessoa digita ou cola, o texto fica como está (nada "pula").
// Ao sair do campo ou apertar Enter, arredonda para o múltiplo de venda e avisa se mudou.
export default function QuantityInput({ value, multiplo, onChange, label = 'Quantidade', className = '' }: Props) {
  const toast = useToast();
  const [texto, setTexto] = useState<string | null>(null);

  const confirmar = () => {
    if (texto === null) return;
    setTexto(null);
    const r = ajustarQuantidade(texto, multiplo);
    if (!r) return; // campo vazio: volta ao valor anterior
    if (r.aviso) toast(r.aviso, 'info');
    if (r.quantidade !== value) onChange(r.quantidade);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    confirmar();
  };

  return (
    <input aria-label={label} inputMode="numeric" autoComplete="off" enterKeyHint="done"
      value={texto ?? String(value)}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={onKeyDown}
      className={className} />
  );
}
