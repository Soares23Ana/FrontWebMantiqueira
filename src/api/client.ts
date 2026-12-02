// Cliente HTTP da API Mantiqueira (/api/v1). Em desenvolvimento o Vite faz proxy para http://localhost:3000;
// em produção defina VITE_API_URL (ex.: https://api.mantiqueira.com.br).
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const API_BASE = `${API_ORIGIN}/api/v1`;
const TOKEN_KEY = 'mantiqueira.token';

export interface ErrorDetail {
  campo?: string;
  mensagem?: string;
  [key: string]: unknown;
}

export const MENSAGEM_ATUALIZANDO = 'O sistema está sendo atualizado. Fale com a equipe técnica.';

// Erro no formato único da API: { sucesso: false, mensagem, codigo, detalhes }.
export class ApiError extends Error {
  status: number;
  codigo: string;
  detalhes: unknown;

  constructor(status: number, mensagem: string, codigo: string, detalhes?: unknown) {
    // 503 MIGRATIONS_PENDENTES: o back está esperando uma atualização do banco. Mensagem fixa e clara para a equipe.
    super(codigo === 'MIGRATIONS_PENDENTES' ? MENSAGEM_ATUALIZANDO : mensagem);
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }

  /** Erros de validação por campo ({ campo: mensagem }), para mostrar embaixo de cada input. */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.detalhes)) return {};
    const out: Record<string, string> = {};
    for (const d of this.detalhes as ErrorDetail[]) {
      if (d.campo && d.mensagem && !out[d.campo]) out[d.campo] = d.mensagem;
    }
    return out;
  }
}

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* navegador sem storage: a sessão dura só esta aba */
  }
};

// Avisado quando a API responde 401 com token (expirou ou usuário desativado).
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

export type Query = Record<string, string | number | boolean | null | undefined>;

export function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: Query;
  /** Caminho fora de /api/v1 (ex.: /saude/detalhado). */
  raw?: boolean;
  headers?: Record<string, string>;
}

export async function request<T>(path: string, { method = 'GET', body, query, raw = false, headers: extra = {} }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { ...extra };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${raw ? API_ORIGIN : API_BASE}${path}${buildQuery(query)}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.', 'SEM_CONEXAO');
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const d = (data ?? {}) as { mensagem?: string; codigo?: string; detalhes?: unknown };
    if (res.status === 401 && token && d.codigo === 'NAO_AUTENTICADO') onUnauthorized?.();
    throw new ApiError(res.status, d.mensagem ?? 'Algo deu errado. Tente novamente.', d.codigo ?? 'ERRO', d.detalhes);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown, query?: Query) => request<T>(path, { method: 'POST', body, query }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  /** O corpo é opcional: as exclusões da equipe mandam { senha_confirmacao }. */
  del: <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body }),
};

/** Busca todas as páginas de uma lista paginada (para exportar CSV). */
export async function fetchAllPages<T>(path: string, key: string, query: Query = {}): Promise<T[]> {
  const out: T[] = [];
  for (let pagina = 1; pagina <= 50; pagina++) {
    const data = await api.get<Record<string, unknown>>(path, { ...query, pagina, limite: 100 });
    out.push(...((data[key] as T[]) ?? []));
    const pag = data.paginacao as { total_paginas: number } | undefined;
    if (!pag || pagina >= pag.total_paginas) break;
  }
  return out;
}

/** Imagem padrão dos produtos sem foto (neutra, funciona no claro e no noturno). */
export const SEM_FOTO = '/img/sem-foto.svg';

/** Imagens em /arquivos/... são servidas pela API; as de /img/... ficam no próprio front. Sem imagem: a foto padrão. */
export function imageUrl(url: string | null | undefined): string {
  if (!url) return SEM_FOTO;
  if (url.startsWith('/arquivos/')) return `${API_ORIGIN}${url}`;
  return url;
}

/** Foto de um produto: a padrão quando a API diz `sem_foto` ou não manda imagem. */
export const temFoto = (p: { imagem_url?: string | null; sem_foto?: boolean } | null | undefined) => !!p?.imagem_url && p.sem_foto !== true;
export const fotoProduto = (p: { imagem_url?: string | null; sem_foto?: boolean } | null | undefined) => imageUrl(temFoto(p) ? p!.imagem_url : null);

/** Baixa um arquivo da API com o token (ex.: modelos de planilha, relatório CSV) e salva com o nome dado. */
export async function baixarArquivo(path: string, nomeArquivo: string): Promise<void> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.', 'SEM_CONEXAO');
  }
  if (!res.ok) {
    let d: { mensagem?: string; codigo?: string } = {};
    try { d = JSON.parse(await res.text()); } catch { /* sem corpo JSON */ }
    throw new ApiError(res.status, d.mensagem ?? 'Não foi possível baixar o arquivo.', d.codigo ?? 'ERRO');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  URL.revokeObjectURL(url);
}

export interface EnvioComProgresso<T> {
  promessa: Promise<T>;
  cancelar: () => void;
}

/**
 * Envia um formulário (multipart) mostrando o progresso, com XMLHttpRequest (o fetch não informa o envio).
 * Usado na importação completa, em que o ZIP de fotos pode ter até 200 MB. Erros no mesmo formato de request().
 */
export function enviarComProgresso<T>(path: string, form: FormData, aoProgredir: (fracao: number) => void): EnvioComProgresso<T> {
  const xhr = new XMLHttpRequest();
  const promessa = new Promise<T>((resolve, reject) => {
    xhr.open('POST', `${API_BASE}${path}`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) aoProgredir(e.loaded / e.total); };
    xhr.onload = () => {
      let data: unknown = null;
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch { data = null; }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data as T);
      const d = (data ?? {}) as { mensagem?: string; codigo?: string; detalhes?: unknown };
      if (xhr.status === 401 && token && d.codigo === 'NAO_AUTENTICADO') onUnauthorized?.();
      reject(new ApiError(xhr.status, d.mensagem ?? 'Algo deu errado. Tente novamente.', d.codigo ?? 'ERRO', d.detalhes));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.', 'SEM_CONEXAO'));
    xhr.onabort = () => reject(new ApiError(0, 'Envio cancelado.', 'CANCELADO'));
    xhr.send(form);
  });
  return { promessa, cancelar: () => xhr.abort() };
}

export const errorMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Algo deu errado. Tente novamente.';
