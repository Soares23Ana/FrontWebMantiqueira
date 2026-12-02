import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Badge from './Badge';

describe('Badge (selo de notificação)', () => {
  it('mostra o número com title e aria-label completos', () => {
    render(<Badge n={3} rotulo="3 pedidos novos" />);
    const selo = screen.getByRole('img', { name: '3 pedidos novos' });
    expect(selo).toHaveTextContent('3');
    expect(selo).toHaveAttribute('title', '3 pedidos novos');
  });

  it('a partir de 100 mostra "99+"; 99 ainda aparece inteiro', () => {
    render(<><Badge n={100} rotulo="100 avisos" /><Badge n={99} rotulo="99 avisos" /></>);
    expect(screen.getByRole('img', { name: '100 avisos' })).toHaveTextContent('99+');
    expect(screen.getByRole('img', { name: '99 avisos' })).toHaveTextContent('99');
  });

  it('nunca aparece com 0, negativo ou sem número', () => {
    const { container } = render(<><Badge n={0} rotulo="0" /><Badge n={-2} rotulo="-2" /><Badge n={undefined} rotulo="x" /></>);
    expect(container).toBeEmptyDOMElement();
  });

  it('não corta: largura mínima, sem quebra e altura fixa; cor pela regra (novidade vermelha, pendência laranja)', () => {
    render(<><Badge n={12} rotulo="12 novos" /><Badge n={5} rotulo="5 pendentes" tom="pendencia" /></>);
    const novo = screen.getByRole('img', { name: '12 novos' });
    expect(novo).toHaveClass('min-w-5', 'h-5', 'whitespace-nowrap', 'shrink-0', 'bg-accent');
    expect(screen.getByRole('img', { name: '5 pendentes' })).toHaveClass('bg-amber-100');
  });

  it('texto próprio no lugar do número ("+2")', () => {
    render(<Badge n={2} texto="+2" rotulo="2 produtos novos para repor estoque" />);
    expect(screen.getByRole('img', { name: '2 produtos novos para repor estoque' })).toHaveTextContent('+2');
  });
});
