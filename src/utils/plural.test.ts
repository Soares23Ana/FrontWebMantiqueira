import { describe, expect, it } from 'vitest';
import { palavra, plural } from './plural';

describe('plural', () => {
  it('singular só com 1; zero e vários no plural', () => {
    expect(plural(1, 'sessão', 'sessões')).toBe('1 sessão');
    expect(plural(0, 'pedido', 'pedidos')).toBe('0 pedidos');
    expect(plural(3, 'pedido', 'pedidos')).toBe('3 pedidos');
  });
  it('número no formato brasileiro', () => {
    expect(plural(1234, 'produto', 'produtos')).toBe('1.234 produtos');
  });
  it('palavra sem o número', () => {
    expect(palavra(1, 'novo', 'novos')).toBe('novo');
    expect(palavra(2, 'novo', 'novos')).toBe('novos');
  });
});
