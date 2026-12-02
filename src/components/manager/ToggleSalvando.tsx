import Icon from '../Icon';
import Toggle from './Toggle';
import type { EstadoAcao } from '../../hooks/useAcao';

/** Indicador pequeno de "salvando" (girando) e "salvo" (✓), num espaço fixo para a linha não pular. */
export function IndicadorAcao({ estado, className = '' }: { estado?: EstadoAcao; className?: string }) {
  return (
    <span className={`inline-grid h-4 w-4 shrink-0 place-items-center ${className}`} aria-live="polite">
      {estado === 'salvando' && (
        <span role="status" aria-label="Salvando" className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent motion-reduce:animate-none" />
      )}
      {estado === 'ok' && (
        <span role="status" aria-label="Salvo" className="text-green-700 dark:text-green-400">
          <Icon name="check" className="h-4 w-4 animate-[aparecer_.2s_ease-out]" />
        </span>
      )}
    </span>
  );
}

/** Selo "Inativo" da linha que acabou de ser desativada e continua visível (esmaecida) até recarregar ou mudar o filtro. */
export function SeloInativo() {
  return <span className="ml-2 inline-block rounded-pill bg-surface px-2 py-0.5 align-middle text-xs font-medium text-muted ring-1 ring-black/10">Inativo</span>;
}

interface Props {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
  estado?: EstadoAcao;
}

/** Chave liga/desliga de linha de tabela: desliza na hora, mostra "salvando" e o ✓, e trava enquanto salva. */
export default function ToggleSalvando({ checked, label, onChange, estado }: Props) {
  return (
    <span className="inline-flex items-center gap-2">
      <Toggle checked={checked} label={label} onChange={onChange} disabled={estado === 'salvando'} />
      <IndicadorAcao estado={estado} />
    </span>
  );
}
