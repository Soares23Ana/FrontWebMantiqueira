import { describe, expect, it } from 'vitest';
import { formatDiaSemana } from './format';
import { periodoAnterior, variacao } from './metricas';
import { ajustarQuantidade, QUANTIDADE_MAXIMA, toMultiple } from './quantidade';
import { linkWhatsApp, telefoneWhats } from './whatsapp';

describe('ajustarQuantidade', () => {
  it('múltiplo certo fica como está, sem aviso', () => {
    expect(ajustarQuantidade('120', 12)).toEqual({ quantidade: 120, aviso: '' });
  });

  it('arredonda para o múltiplo mais próximo e avisa', () => {
    expect(ajustarQuantidade('125', 12)).toEqual({ quantidade: 120, aviso: 'Ajustamos para 120 (vendido em múltiplos de 12)' });
    expect(ajustarQuantidade('7', 12)?.quantidade).toBe(12);
  });

  it('mínimo de 1 múltiplo (0 vira o múltiplo)', () => {
    expect(ajustarQuantidade('0', 6)).toEqual({ quantidade: 6, aviso: 'Ajustamos para 6 (vendido em múltiplos de 6)' });
    expect(ajustarQuantidade('0', 1)).toEqual({ quantidade: 1, aviso: 'Ajustamos para 1 (quantidade mínima)' });
  });

  it('aceita texto colado com pontos e letras', () => {
    expect(ajustarQuantidade('1.200', 12)?.quantidade).toBe(1200);
    expect(ajustarQuantidade(' 36 un', 12)?.quantidade).toBe(36);
  });

  it('respeita o limite de 100.000 da API, no múltiplo de venda', () => {
    expect(ajustarQuantidade('250000', 1)).toEqual({ quantidade: 100000, aviso: 'Ajustamos para 100.000 (limite de 100.000 unidades por item)' });
    expect(ajustarQuantidade('999999', 12)?.quantidade).toBe(99996);
    expect(toMultiple(QUANTIDADE_MAXIMA + 50, 7, QUANTIDADE_MAXIMA)).toBe(99995);
  });

  it('sem número nenhum devolve null (o campo volta ao valor anterior)', () => {
    expect(ajustarQuantidade('', 12)).toBeNull();
    expect(ajustarQuantidade('abc', 12)).toBeNull();
  });
});

describe('formatDiaSemana', () => {
  it('mostra o dia da semana abreviado e dia/mês', () => {
    expect(formatDiaSemana('2026-12-03')).toBe('qui., 03/12');
    expect(formatDiaSemana('2026-12-06')).toBe('dom., 06/12');
    expect(formatDiaSemana('2027-01-02')).toBe('sáb., 02/01');
  });
});

describe('Métricas: período anterior e variação', () => {
  it('período anterior tem a mesma duração e termina na véspera', () => {
    expect(periodoAnterior('2026-11-01', '2026-11-30')).toEqual({ de: '2026-10-02', ate: '2026-10-31' });
    expect(periodoAnterior('2026-12-01', '2026-12-01')).toEqual({ de: '2026-11-30', ate: '2026-11-30' });
    expect(periodoAnterior('2026-03-01', '2026-03-07')).toEqual({ de: '2026-02-22', ate: '2026-02-28' });
  });

  it('variação em % com seta; zero antes vira "antes: 0"', () => {
    expect(variacao(112, 100)).toEqual({ tipo: 'subiu', pct: 12, texto: '▲ 12%' });
    expect(variacao(50, 100)).toEqual({ tipo: 'caiu', pct: -50, texto: '▼ 50%' });
    expect(variacao(7, 7).tipo).toBe('igual');
    expect(variacao(3, 0)).toEqual({ tipo: 'novo', pct: 0, texto: 'antes: 0' });
  });
});

describe('WhatsApp', () => {
  it('telefone com 55 na frente e link com a mensagem codificada', () => {
    expect(telefoneWhats('(19) 99999-0000')).toBe('5519999990000');
    expect(telefoneWhats('5519999990000')).toBe('5519999990000');
    expect(telefoneWhats('1234')).toBeNull();
    expect(linkWhatsApp('5519999990000', 'Olá, Ana!')).toBe('https://wa.me/5519999990000?text=Ol%C3%A1%2C%20Ana!');
  });
});
