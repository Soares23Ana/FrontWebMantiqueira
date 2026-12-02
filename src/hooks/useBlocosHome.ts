import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { CHAVES_HOME } from '../data/paginaInicial';
import type { ConteudoAbertura, ConteudoBeneficios, ConteudoFaixa } from '../data/paginaInicial';
import type { ItemMarcaHome } from '../data/paletaMarcas';

export interface BlocosHome {
  abertura: Partial<ConteudoAbertura> | null;
  faixa: Partial<ConteudoFaixa> | null;
  beneficios: Partial<ConteudoBeneficios> | null;
  marcas: { itens?: ItemMarcaHome[] } | null;
}

const VAZIO: BlocosHome = { abertura: null, faixa: null, beneficios: null, marcas: null };
const CHAVE_CACHE = 'mantiqueira:blocos-home';
/** Sem resposta nesse tempo (primeira visita), a loja mostra o padrão. */
export const ESPERA_MAXIMA_MS = 800;

function lerCache(): BlocosHome | null {
  try {
    const bruto = localStorage.getItem(CHAVE_CACHE);
    return bruto ? { ...VAZIO, ...(JSON.parse(bruto) as BlocosHome) } : null;
  } catch {
    return null;
  }
}

// Uma busca por carregamento da página, compartilhada por Hero, faixa e benefícios.
let promessa: Promise<BlocosHome> | null = null;
let ultimo: BlocosHome | null = null;

function buscar(): Promise<BlocosHome> {
  if (!promessa) {
    promessa = api.get<{ blocos: { chave: string; ativo?: boolean; conteudo: unknown }[] }>('/cms/blocos')
      .then((r) => {
        // A equipe logada recebe também os blocos desligados: a loja só usa os ligados.
        const ativo = (chave: string) => r.blocos.find((b) => b.chave === chave && b.ativo !== false)?.conteudo ?? null;
        const blocos: BlocosHome = {
          abertura: ativo(CHAVES_HOME.abertura) as BlocosHome['abertura'],
          faixa: ativo(CHAVES_HOME.faixa) as BlocosHome['faixa'],
          beneficios: ativo(CHAVES_HOME.beneficios) as BlocosHome['beneficios'],
          marcas: ativo(CHAVES_HOME.marcas) as BlocosHome['marcas'],
        };
        ultimo = blocos;
        try { localStorage.setItem(CHAVE_CACHE, JSON.stringify(blocos)); } catch { /* sem espaço: segue sem cache */ }
        return blocos;
      })
      .catch(() => {
        promessa = null; // tenta de novo na próxima visita à página
        return ultimo ?? lerCache() ?? VAZIO;
      });
  }
  return promessa;
}

/** Só para os testes: esquece a busca e o cache. */
export function limparBlocosHome() {
  promessa = null;
  ultimo = null;
  try { localStorage.removeItem(CHAVE_CACHE); } catch { /* nada */ }
}

/**
 * Blocos da página inicial. Sem piscar: com a última versão guardada no navegador, mostra ela na hora (e atualiza quando
 * a API responder); na primeira visita, `pronto` fica falso até a resposta (no máximo 800 ms), para a seção não aparecer
 * com o padrão e trocar logo em seguida.
 */
export function useBlocosHome(): { blocos: BlocosHome; pronto: boolean } {
  const [estado, setEstado] = useState<{ blocos: BlocosHome; pronto: boolean }>(() => {
    const guardado = ultimo ?? lerCache();
    return guardado ? { blocos: guardado, pronto: true } : { blocos: VAZIO, pronto: false };
  });
  useEffect(() => {
    let vivo = true;
    const limite = setTimeout(() => vivo && setEstado((e) => (e.pronto ? e : { ...e, pronto: true })), ESPERA_MAXIMA_MS);
    buscar().then((blocos) => vivo && setEstado({ blocos, pronto: true }));
    return () => { vivo = false; clearTimeout(limite); };
  }, []);
  return estado;
}
