import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }));

import QuantityInput from './QuantityInput';

function Campo({ inicial = 12, multiplo = 12, onChange = vi.fn() }: { inicial?: number; multiplo?: number; onChange?: (n: number) => void }) {
  const [q, setQ] = useState(inicial);
  return <QuantityInput value={q} multiplo={multiplo} onChange={(n) => { setQ(n); onChange(n); }} />;
}

describe('Campo de quantidade', () => {
  it('deixa digitar livremente: o valor não "pula" a cada tecla', async () => {
    render(<Campo />);
    const campo = screen.getByLabelText('Quantidade');
    await userEvent.clear(campo);
    await userEvent.type(campo, '125');
    expect(campo).toHaveValue('125');
    await userEvent.clear(campo);
    expect(campo).toHaveValue('');
  });

  it('ao sair do campo arredonda para o múltiplo e avisa', async () => {
    toast.mockReset();
    const onChange = vi.fn();
    render(<Campo onChange={onChange} />);
    const campo = screen.getByLabelText('Quantidade');
    await userEvent.clear(campo);
    await userEvent.type(campo, '125');
    await userEvent.tab();
    expect(campo).toHaveValue('120');
    expect(onChange).toHaveBeenCalledWith(120);
    expect(toast).toHaveBeenCalledWith('Ajustamos para 120 (vendido em múltiplos de 12)', 'info');
  });

  it('Enter também confirma; colar funciona', async () => {
    toast.mockReset();
    const onChange = vi.fn();
    render(<Campo onChange={onChange} />);
    const campo = screen.getByLabelText('Quantidade');
    await userEvent.clear(campo);
    await userEvent.click(campo);
    await userEvent.paste('1.200');
    await userEvent.keyboard('{Enter}');
    expect(campo).toHaveValue('1200');
    expect(onChange).toHaveBeenCalledWith(1200);
    // 1.200 já é múltiplo de 12: aceita sem aviso.
    expect(toast).not.toHaveBeenCalled();
  });

  it('campo vazio volta ao valor anterior, sem aviso', async () => {
    toast.mockReset();
    const onChange = vi.fn();
    render(<Campo inicial={24} onChange={onChange} />);
    const campo = screen.getByLabelText('Quantidade');
    await userEvent.clear(campo);
    await userEvent.tab();
    expect(campo).toHaveValue('24');
    expect(onChange).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});
