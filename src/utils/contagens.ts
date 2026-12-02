import { STATUS_FLUXO } from '../types';
import type { StatusPedido } from '../types';

// Leitura defensiva das contagens que alimentam faixas e chips. Formatos confirmados no back:
//   GET /pedidos/contagens  → { por_status: { [status]: n }, total, novos, parados }
//   GET /clientes/contagens → { total, novos_7_dias, sem_cnpj, com_pedido_senha, inativos }
// Resposta ausente ou fora do formato vira erro: a tela esconde os números e oferece "Tentar de novo", sem quebrar.

export interface ContagensPedidos {
  por_status: Record<StatusPedido, number>;
  total: number;
  novos: number;
  parados: number;
}

export interface ContagensClientes {
  total: number;
  novos_7_dias: number;
  sem_cnpj: number;
  com_pedido_senha: number;
  inativos: number;
}

export class ContagemInvalida extends Error {
  constructor(rota: string) {
    super(`Não deu para ler os números de ${rota}.`);
    this.name = 'ContagemInvalida';
  }
}

/** Número inteiro >= 0 (aceita texto só com dígitos, como o MySQL devolve em SUM). Senão, undefined. */
export function numero(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.trunc(v) : undefined;
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v);
  return undefined;
}

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Valida GET /pedidos/contagens. Status ausente conta 0; sem por_status, a resposta é inválida. */
export function lerContagensPedidos(d: unknown): ContagensPedidos {
  if (!objeto(d) || !objeto(d.por_status)) throw new ContagemInvalida('/pedidos/contagens');
  const bruto = d.por_status;
  const todos: StatusPedido[] = [...STATUS_FLUXO, 'Cancelado'];
  if (!todos.some((s) => numero(bruto[s]) !== undefined)) throw new ContagemInvalida('/pedidos/contagens');
  const por_status = Object.fromEntries(todos.map((s) => [s, numero(bruto[s]) ?? 0])) as Record<StatusPedido, number>;
  const soma = Object.values(por_status).reduce((a, n) => a + n, 0);
  return { por_status, total: numero(d.total) ?? soma, novos: numero(d.novos) ?? 0, parados: numero(d.parados) ?? 0 };
}

/** Valida GET /clientes/contagens. Sem "total" numérico, a resposta é inválida; um campo ausente conta 0. */
export function lerContagensClientes(d: unknown): ContagensClientes {
  if (!objeto(d) || numero(d.total) === undefined) throw new ContagemInvalida('/clientes/contagens');
  return {
    total: numero(d.total) ?? 0,
    novos_7_dias: numero(d.novos_7_dias) ?? 0,
    sem_cnpj: numero(d.sem_cnpj) ?? 0,
    com_pedido_senha: numero(d.com_pedido_senha) ?? 0,
    inativos: numero(d.inativos) ?? 0,
  };
}
