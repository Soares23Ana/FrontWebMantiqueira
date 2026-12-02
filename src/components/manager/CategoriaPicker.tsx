import { useId, useState } from 'react';
import type { OpcaoCategoria } from '../../utils/importacao';
import { semAcento } from '../../utils/importacao';

interface Props {
  opcoes: OpcaoCategoria[];
  /** Chave da opção escolhida ('' = nenhuma). */
  value: string;
  onChange: (opcao: OpcaoCategoria | null) => void;
  /** Texto do rótulo (lido pelo leitor de tela; visível quando showLabel). */
  label: string;
  showLabel?: boolean;
  disabled?: boolean;
}

// Seletor "Categoria > Subcategoria" com busca: um campo para filtrar e a lista nativa (funciona no teclado e no celular).
export default function CategoriaPicker({ opcoes, value, onChange, label, showLabel = false, disabled = false }: Props) {
  const [busca, setBusca] = useState('');
  const id = useId();
  const termo = semAcento(busca.trim());
  const filtradas = termo ? opcoes.filter((o) => semAcento(o.rotulo).includes(termo) || o.chave === value) : opcoes;
  const campo = 'min-h-11 w-full min-w-0 rounded-control border border-black/10 bg-white px-3 py-2 text-sm md:min-h-0';
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={`${id}-sel`} className={showLabel ? 'text-sm text-muted' : 'sr-only'}>{label}</label>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} disabled={disabled}
        placeholder="Buscar categoria..." aria-label={`Buscar em: ${label}`} className={campo} />
      <select id={`${id}-sel`} value={value} disabled={disabled} className={campo}
        onChange={(e) => onChange(opcoes.find((o) => o.chave === e.target.value) ?? null)}>
        <option value="">{filtradas.length === 0 ? 'Nenhuma categoria com esse nome' : 'Escolha a categoria do site'}</option>
        {filtradas.map((o) => <option key={o.chave} value={o.chave}>{o.rotulo}</option>)}
      </select>
    </div>
  );
}
