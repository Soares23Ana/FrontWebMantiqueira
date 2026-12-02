import type { ReactNode } from 'react';

interface Props {
  headers: string[];
  /** Texto (ou conteúdo, ex.: com o botão "Limpar filtros") mostrado quando não há linhas. */
  empty: ReactNode;
  isEmpty: boolean;
  children: ReactNode; // linhas <tr>
  footer?: ReactNode;
  /** Classes por coluna do cabeçalho (ex.: larguras), na mesma ordem de headers. */
  colunas?: string[];
}

export default function TableCard({ headers, empty, isEmpty, children, footer, colunas }: Props) {
  return (
    <div className="overflow-hidden rounded-card border border-black/10 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead className="bg-surface text-sm text-muted">
            <tr>{headers.map((h, i) => <th key={h || i} className={`whitespace-nowrap px-4 py-3 font-medium ${colunas?.[i] ?? ''}`}>{h}</th>)}</tr>
          </thead>
          <tbody className="[&>tr]:border-t [&>tr]:border-black/10">{children}</tbody>
        </table>
      </div>
      {isEmpty && (typeof empty === 'string' ? <p className="p-8 text-center text-muted">{empty}</p> : empty)}
      {footer}
    </div>
  );
}
