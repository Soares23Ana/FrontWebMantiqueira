import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import type { IconName } from './Icon';

interface Props {
  label: string;
  value: number | string;
  icon?: IconName;
  hint?: string;
  highlight?: boolean; // vermelho quando há algo a resolver
  /** Se vier, o cartão inteiro vira um link para a tela de detalhes. */
  to?: string;
  /** Linha extra abaixo do número (ex.: variação em relação ao período anterior). */
  extra?: ReactNode;
}

export default function StatCard({ label, value, icon, hint, highlight = false, to, extra }: Props) {
  const alert = highlight && Number(value) > 0;
  const cartao = (
    <div className={`rounded-card border p-5 ${alert ? 'border-accent/40 bg-accent/5' : 'border-black/10 bg-white'}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-muted">{label}</p>
        {icon && (
          <span className={`grid h-9 w-9 place-items-center rounded-box ${alert ? 'bg-accent/10 text-accent' : 'bg-brand/10 text-brand'}`}>
            <Icon name={icon} className="h-5 w-5" />
          </span>
        )}
      </div>
      <p className={`mt-1 text-2xl font-extrabold sm:text-3xl ${alert ? 'text-accent' : 'text-brand'}`}>{value}</p>
      {extra}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
  if (!to) return cartao;
  return (
    <Link to={to} aria-label={`${label}: ver detalhes`}
      className="block rounded-card transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
      {cartao}
    </Link>
  );
}
