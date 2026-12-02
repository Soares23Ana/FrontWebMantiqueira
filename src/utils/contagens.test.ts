import { describe, expect, it } from 'vitest';
import { ContagemInvalida, lerContagensClientes, lerContagensPedidos, numero } from './contagens';
import { listaCurta, marcasCriadas, rotuloOrigemMarca, textoMarcasNovas } from './importacao';

describe('contagens: formato confirmado no back', () => {
  it('GET /pedidos/contagens no formato do back passa como está', () => {
    const d = { por_status: { 'Aguardando Separação': 4, 'Em Separação': 2, 'Saiu para Entrega': 1, Entregue: 7, Cancelado: 1 }, total: 15, novos: 3, parados: 1 };
    expect(lerContagensPedidos(d)).toEqual(d);
  });

  it('pedidos: números em texto viram número; etapa ausente conta 0; total ausente é a soma', () => {
    const r = lerContagensPedidos({ por_status: { 'Aguardando Separação': '5', Entregue: 2 } });
    expect(r.por_status).toEqual({ 'Aguardando Separação': 5, 'Em Separação': 0, 'Saiu para Entrega': 0, Entregue: 2, Cancelado: 0 });
    expect(r.total).toBe(7);
    expect(r.novos).toBe(0);
    expect(r.parados).toBe(0);
  });

  it('pedidos: resposta ausente ou sem por_status é inválida', () => {
    for (const d of [null, undefined, {}, [], 'x', { por_status: null }, { por_status: { Outro: 1 } }, { pedidos: [], paginacao: {} }]) {
      expect(() => lerContagensPedidos(d)).toThrow(ContagemInvalida);
    }
  });

  it('GET /clientes/contagens: formato do back, campo ausente conta 0, sem total é inválido', () => {
    const d = { total: 5, novos_7_dias: 1, sem_cnpj: 0, com_pedido_senha: 2, inativos: 1 };
    expect(lerContagensClientes(d)).toEqual(d);
    expect(lerContagensClientes({ total: '3' })).toEqual({ total: 3, novos_7_dias: 0, sem_cnpj: 0, com_pedido_senha: 0, inativos: 0 });
    for (const x of [null, {}, { total: -1 }, { total: 'muitos' }, { clientes: [] }]) expect(() => lerContagensClientes(x)).toThrow(ContagemInvalida);
  });

  it('numero(): só inteiros >= 0', () => {
    expect(numero(3)).toBe(3);
    expect(numero('12')).toBe(12);
    expect(numero(-1)).toBeUndefined();
    expect(numero(NaN)).toBeUndefined();
    expect(numero('1a')).toBeUndefined();
    expect(numero(null)).toBeUndefined();
  });
});

describe('importação: origem da marca e marcas novas', () => {
  it('rótulos de origem_marca pelo contrato; o antigo palavra_nome ainda vale; sem origem ou valor desconhecido, vazio', () => {
    expect(rotuloOrigemMarca('planilha')).toBe('da planilha');
    expect(rotuloOrigemMarca('regra_nome')).toBe('pela palavra no nome');
    expect(rotuloOrigemMarca('palavra_nome')).toBe('pela palavra no nome');
    expect(rotuloOrigemMarca('mapa_fabricante')).toBe('pelo fabricante');
    expect(rotuloOrigemMarca('fabricante')).toBe('pelo fabricante');
    expect(rotuloOrigemMarca(undefined)).toBe('');
    expect(rotuloOrigemMarca(null)).toBe('');
    for (const v of ['outra_coisa', 'nome', 'mapa_erp', 'mantida']) expect(rotuloOrigemMarca(v)).toBe('');
  });

  it('marcas novas: número em marcas_criadas e nomes (opcionais) em marcas_criadas_nomes', () => {
    expect(marcasCriadas({ marcas_criadas: 3 })).toEqual({ total: 3, nomes: [] });
    expect(marcasCriadas({ marcas_criadas: 2, marcas_criadas_nomes: ['Huggies', 'Bic'] })).toEqual({ total: 2, nomes: ['Huggies', 'Bic'] });
    // Só a lista: o total é o tamanho dela; nomes vazios são ignorados.
    expect(marcasCriadas({ marcas_criadas_nomes: ['Huggies', ' ', 'Bic'] })).toEqual({ total: 2, nomes: ['Huggies', 'Bic'] });
    expect(marcasCriadas(null)).toEqual({ total: 0, nomes: [] });
  });

  it('texto do resumo: "N marcas novas", com os nomes quando vierem; nada quando é 0', () => {
    expect(textoMarcasNovas({ marcas_criadas: 4 })).toBe('4 marcas novas');
    expect(textoMarcasNovas({ marcas_criadas: 1 })).toBe('1 marca nova');
    expect(textoMarcasNovas({ marcas_criadas: 2, marcas_criadas_nomes: ['Huggies', 'Bic'] })).toBe('2 marcas novas: Huggies e Bic');
    expect(textoMarcasNovas({ marcas_criadas: 1, marcas_criadas_nomes: ['Bic'] })).toBe('1 marca nova: Bic');
    expect(textoMarcasNovas({ marcas_criadas: 0 })).toBe('');
    expect(textoMarcasNovas(undefined)).toBe('');
  });

  it('lista curta para o resumo', () => {
    expect(listaCurta(['A'])).toBe('A');
    expect(listaCurta(['A', 'B', 'C'])).toBe('A, B e C');
    expect(listaCurta(['A', 'B', 'C', 'D', 'E', 'F', 'G'])).toBe('A, B, C, D, E e mais 2');
  });
});

describe('ajuda da Importação', () => {
  it('explica as marcas por palavra e a origem da marca, com link direto para a sub-aba', async () => {
    const { AJUDA } = await import('../data/ajuda');
    const perguntas = AJUDA.importacao.perguntas;
    const regra = perguntas.find((p) => p.pergunta.includes('marcas por palavra'));
    expect(regra?.link?.para).toBe('/gestor/importacao?aba=mapas&tipo=marcas-nome');
    expect(perguntas.some((p) => p.pergunta === 'De onde vem a marca na prévia?')).toBe(true);
  });
});
