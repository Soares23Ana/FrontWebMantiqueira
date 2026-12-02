import { plural } from './plural';

// Tradução da tela "Saúde do sistema": nomes das tarefas, frequência, resultado curto e datas relativas (Brasília).

export interface JobSaude {
  nome: string;
  descricao: string;
  expressao: string;
  ativo: boolean;
  proxima_execucao: string | null;
  ultima_execucao: string | null;
  ultimo_status?: 'sucesso' | 'falha' | 'ignorado' | null;
  ultima_duracao_ms?: number | null;
  falhas_seguidas?: number;
  atrasado?: boolean;
  situacao?: 'ok' | 'degradado';
  ultimo_resultado: unknown;
  ultimo_erro: string | null;
}

export type EstadoTarefa = 'ok' | 'atencao' | 'falha' | 'nunca';

const NOMES: Record<string, { nome: string; frequencia: string }> = {
  catalogo: { nome: 'Importação do catálogo', frequencia: 'A cada hora' },
  'carga-completa': { nome: 'Carga completa', frequencia: 'Todo dia à meia-noite' },
  estoque: { nome: 'Atualização de estoque', frequencia: 'A cada 30 min' },
  'limpeza-eventos': { nome: 'Limpeza de dados antigos', frequencia: 'Todo dia às 03:00' },
  'limpeza-importacoes': { nome: 'Limpeza de importações', frequencia: 'A cada hora' },
};

export const nomeTarefa = (nome: string) => NOMES[nome]?.nome ?? nome;

const dois = (n: number) => String(n).padStart(2, '0');

/**
 * Frequência em português a partir da expressão cron (as de catálogo, carga e estoque vêm do ambiente do servidor).
 * Formatos comuns; o resto usa o texto conhecido da tarefa, ou a própria expressão.
 */
export function frequencia(expressao: string, nome?: string): string {
  const partes = expressao.trim().split(/\s+/);
  const [min, hora, dia, mes, semana] = partes.length === 6 ? partes.slice(1) : partes;
  const todoDia = dia === '*' && mes === '*' && semana === '*';
  if (todoDia && partes.length >= 5) {
    const passoMin = /^\*\/(\d+)$/.exec(min ?? '');
    if (passoMin && hora === '*') return `A cada ${passoMin[1]} min`;
    if (/^\d+$/.test(min ?? '') && hora === '*') return 'A cada hora';
    const passoHora = /^\*\/(\d+)$/.exec(hora ?? '');
    if (/^\d+$/.test(min ?? '') && passoHora) return `A cada ${passoHora[1]} h`;
    if (/^\d+$/.test(min ?? '') && /^\d+$/.test(hora ?? '')) {
      return Number(hora) === 0 && Number(min) === 0 ? 'Todo dia à meia-noite' : `Todo dia às ${dois(Number(hora))}:${dois(Number(min))}`;
    }
  }
  return (nome && NOMES[nome]?.frequencia) ?? expressao;
}

const FUSO = 'America/Sao_Paulo';
const diaBR = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const horaBR = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const dataBR = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).format(d);

/** "hoje 03:00", "ontem 23:15", "amanhã 00:00" ou "28/11 10:00", no horário de Brasília. */
export function quando(iso: string | null | undefined, agora = new Date()): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const um = 86400000;
  const dia = diaBR(d);
  const rel = dia === diaBR(agora) ? 'hoje' : dia === diaBR(new Date(agora.getTime() - um)) ? 'ontem' : dia === diaBR(new Date(agora.getTime() + um)) ? 'amanhã' : dataBR(d);
  return `${rel} ${horaBR(d)}`;
}

/** Só o horário quando é hoje ("04:00"); senão, como em quando(). */
export function quandoProxima(iso: string | null | undefined, agora = new Date()): string {
  const q = quando(iso, agora);
  return q.startsWith('hoje ') ? q.slice(5) : q;
}

const curto = (t: string, max = 80) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

// Soma as contagens de um relatório de limpeza ({ removidos, previas_expiradas, redefinicoes_senha: {...} }).
function somaContagens(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === 'object') return Object.values(v as Record<string, unknown>).reduce<number>((s, x) => s + (typeof x === 'string' ? 0 : somaContagens(x)), 0);
  return 0;
}

/** Resultado curto, sempre em português e nunca em JSON. */
export function resultadoCurto(j: Pick<JobSaude, 'ultimo_status' | 'ultimo_resultado' | 'ultimo_erro' | 'ultima_execucao'>): string {
  if (j.ultimo_status === 'falha' || j.ultimo_erro) return `Falhou: ${curto(j.ultimo_erro?.trim() || 'erro sem mensagem')}`;
  const r = j.ultimo_resultado;
  if (!j.ultima_execucao && r == null) return 'Ainda não rodou';
  if (r == null) return 'Concluída';
  if (typeof r === 'string') return /nenhum arquivo/i.test(r) ? 'Nada para processar' : curto(r);
  if (Array.isArray(r)) {
    if (r.length === 0) return 'Nada para processar';
    const st = (x: unknown) => (x && typeof x === 'object' ? String((x as { status?: unknown }).status ?? '') : '');
    const falhas = r.filter((x) => st(x) === 'falha').length;
    const ignorados = r.filter((x) => st(x) === 'ignorado').length;
    const feitos = r.length - falhas - ignorados;
    const partes = [
      feitos > 0 ? plural(feitos, 'arquivo processado', 'arquivos processados') : '',
      falhas > 0 ? `${plural(falhas, 'arquivo', 'arquivos')} com falha` : '',
      ignorados > 0 ? `${plural(ignorados, 'arquivo adiado', 'arquivos adiados')}` : '',
    ].filter(Boolean);
    return partes.join(' · ');
  }
  if (typeof r === 'object') {
    const o = r as Record<string, unknown>;
    if (typeof o.ignorado === 'string') return `Adiada: ${curto(o.ignorado)}`;
    const n = somaContagens(o);
    return n > 0 ? plural(n, 'registro antigo removido', 'registros antigos removidos') : 'Nada a limpar';
  }
  return 'Concluída';
}

/** Ponto de status: verde ok; amarelo adiada ou atrasada; vermelho falhou; cinza ainda não rodou. */
export function estadoTarefa(j: JobSaude): EstadoTarefa {
  if (j.ultimo_status === 'falha' || j.ultimo_erro) return 'falha';
  if (j.atrasado || j.ultimo_status === 'ignorado' || (j.situacao === 'degradado')) return 'atencao';
  if (!j.ultima_execucao && !j.ultimo_status) return 'nunca';
  return 'ok';
}

/** Resultado completo, legível (para o "Detalhes"): texto, lista de arquivos ou contagens. */
export function resultadoCompleto(r: unknown): string[] {
  if (r == null) return [];
  if (typeof r === 'string') return [r];
  if (Array.isArray(r)) {
    return r.map((x) => {
      if (!x || typeof x !== 'object') return String(x);
      const o = x as Record<string, unknown>;
      return [o.arquivo, o.status, o.motivo ?? o.erro].filter((v) => v != null && v !== '').map(String).join(' · ');
    });
  }
  const linhas: string[] = [];
  const andar = (o: Record<string, unknown>, prefixo = '') => {
    for (const [k, v] of Object.entries(o)) {
      const rotulo = `${prefixo}${k.replace(/_/g, ' ')}`;
      if (v && typeof v === 'object' && !Array.isArray(v)) andar(v as Record<string, unknown>, `${rotulo} › `);
      else linhas.push(`${rotulo}: ${Array.isArray(v) ? v.length : String(v)}`);
    }
  };
  if (typeof r === 'object') andar(r as Record<string, unknown>);
  return linhas;
}
