import { describe, expect, it } from 'vitest';
import { hojeEmBrasilia, intervaloDoAtalho, somarDias } from './periodo';

describe('atalhos de período', () => {
  it('"hoje" é o dia de Brasília (às 01h UTC ainda é o dia anterior)', () => {
    expect(hojeEmBrasilia(new Date('2026-12-02T01:00:00Z'))).toBe('2026-12-01');
    expect(hojeEmBrasilia(new Date('2026-12-02T15:00:00Z'))).toBe('2026-12-02');
  });

  it('7 dias e 30 dias contam o dia de hoje; "Este mês" começa no dia 1', () => {
    expect(intervaloDoAtalho('hoje', '2026-12-02')).toEqual({ de: '2026-12-02', ate: '2026-12-02' });
    expect(intervaloDoAtalho('7d', '2026-12-02')).toEqual({ de: '2026-11-26', ate: '2026-12-02' });
    expect(intervaloDoAtalho('30d', '2026-12-02')).toEqual({ de: '2026-11-03', ate: '2026-12-02' });
    expect(intervaloDoAtalho('mes', '2026-12-02')).toEqual({ de: '2026-12-01', ate: '2026-12-02' });
  });

  it('somarDias atravessa mês e ano', () => {
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
});
