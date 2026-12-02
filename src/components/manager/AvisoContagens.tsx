/** Aviso discreto quando os números (contagens) não carregaram: a lista continua funcionando. */
export default function AvisoContagens({ onRetry, className = '' }: { onRetry: () => void; className?: string }) {
  return (
    <p role="status" className={`flex flex-wrap items-center gap-x-2 text-sm text-muted ${className}`}>
      Não deu para carregar os números.
      <button type="button" onClick={onRetry}
        className="inline-flex min-h-11 items-center font-extrabold text-brand underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand md:min-h-0">
        Tentar de novo
      </button>
    </p>
  );
}
