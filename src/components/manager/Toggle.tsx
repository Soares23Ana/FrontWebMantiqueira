interface Props {
  checked: boolean;
  label: string; // lido por leitores de tela
  onChange: (checked: boolean) => void;
  /** Travado (ex.: enquanto salva): não aceita clique e fica com o cursor de bloqueado. */
  disabled?: boolean;
}

export default function Toggle({ checked, label, onChange, disabled = false }: Props) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} aria-busy={disabled || undefined}
      onClick={() => onChange(!checked)}
      // before: área de toque de 44 px no celular sem mudar o tamanho visível da chave
      className={`group relative h-6 w-11 shrink-0 rounded-full ring-1 ring-inset ring-white/25 transition-colors duration-300 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none ${checked ? 'bg-[#4757f0]' : 'bg-[#e30613]'}`}>
      {/* a bolinha desliza com um leve "quique" no fim e se alonga enquanto o botão é pressionado */}
      <span style={{ transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-[#fff] shadow transition-all duration-300 motion-reduce:transition-none group-active:w-6 ${checked ? 'translate-x-5 group-active:translate-x-4' : ''}`} />
    </button>
  );
}
