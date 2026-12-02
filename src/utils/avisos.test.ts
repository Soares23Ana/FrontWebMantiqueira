import { describe, expect, it } from 'vitest';
import { avisoConhecido, avisosAtivos, fraseAviso, lerAvisos, rotaAviso, temAvisoNovo } from './avisos';

describe('avisos do gestor', () => {
  it('contas_exemplo e contatos_exemplo: frase com número e destino fixo', () => {
    expect(fraseAviso({ tipo: 'contas_exemplo', quantidade: 1, titulo: 'x' })).toBe('1 conta de exemplo na equipe');
    expect(fraseAviso({ tipo: 'contas_exemplo', quantidade: 1200, titulo: 'x' })).toBe('1.200 contas de exemplo na equipe');
    expect(fraseAviso({ tipo: 'contatos_exemplo', quantidade: 2, titulo: 'x' })).toBe('2 contatos de exemplo nas configurações');
    expect(fraseAviso({ tipo: 'contatos_exemplo', quantidade: null, titulo: 'x' })).toBe('Contatos de exemplo nas configurações');
    expect(rotaAviso({ tipo: 'contas_exemplo', rota: '/outra' })).toBe('/gestor/equipe');
    expect(rotaAviso({ tipo: 'contatos_exemplo', rota: '' })).toBe('/gestor/configuracoes');
  });

  it('tipo desconhecido: texto do back e link neutro para o Painel', () => {
    expect(avisoConhecido('algo_novo')).toBe(false);
    expect(avisoConhecido('toString')).toBe(false);
    expect(fraseAviso({ tipo: 'algo_novo', quantidade: 3, titulo: 'Algo novo' })).toBe('Algo novo');
    expect(fraseAviso({ tipo: 'algo_novo', quantidade: 3, titulo: '' })).toBe('Aviso');
    expect(rotaAviso({ tipo: 'algo_novo', rota: '/gestor/produtos' })).toBe('/gestor');
    // Tipo conhecido com rota estranha também não sai do gestor.
    expect(rotaAviso({ tipo: 'estoque_baixo', rota: 'https://fora.invalido' })).toBe('/gestor');
    expect(rotaAviso({ tipo: 'estoque_baixo', rota: '/gestor/produtos?atencao=repor' })).toBe('/gestor/produtos?atencao=repor');
  });

  it('lerAvisos confere a resposta: ignora itens inválidos, aceita número em texto e quantidade ausente', () => {
    const r = lerAvisos({ avisos: [null, 3, { titulo: 'sem tipo' }, { tipo: 'contas_exemplo', quantidade: '2' }, { tipo: 'x', titulo: 'X', quantidade: 'abc' }] });
    expect(r.avisos).toEqual([
      { tipo: 'contas_exemplo', quantidade: 2, titulo: '', detalhe: '', rota: '' },
      { tipo: 'x', quantidade: null, titulo: 'X', detalhe: '', rota: '' },
    ]);
    expect(r.total).toBe(2);
    expect(lerAvisos(null)).toEqual({ total: 0, avisos: [] });
    expect(lerAvisos({ avisos: 'quebrado' })).toEqual({ total: 0, avisos: [] });
  });

  it('quantidade 0 some; sem quantidade vale e conta como 1 no "visto"', () => {
    const lista = lerAvisos({ avisos: [{ tipo: 'contas_exemplo', quantidade: 0 }, { tipo: 'contatos_exemplo' }] }).avisos;
    expect(avisosAtivos(lista).map((a) => a.tipo)).toEqual(['contatos_exemplo']);
    expect(temAvisoNovo(lista, {})).toBe(true);
    expect(temAvisoNovo(lista, { contatos_exemplo: 1 })).toBe(false);
  });
});
