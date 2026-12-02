import { ApiError, errorMessage } from '../api/client';
import type { Usuario } from '../types';

// Exclusões da equipe com a senha (contrato: docs/API.md do back, "Exclusões: permissão pode_excluir e senha de confirmação").
// Os nomes ficam todos aqui, para ajustar num lugar só:
// - permissão no usuário: `pode_excluir` (em /auth/me, no login e em /admin/usuarios);
// - toda exclusão manda `{ senha_confirmacao }` no corpo do DELETE;
// - 401 SENHA_CONFIRMACAO_INVALIDA = senha errada (não desloga: só NAO_AUTENTICADO desloga), 403 SEM_PERMISSAO_EXCLUIR,
//   409 = não dá para excluir (a mensagem do back explica).
// - 429 MUITAS_TENTATIVAS = senha errada vezes demais (mostra a mensagem do back).
// - produto: `DELETE /produtos/:id/definitivo` (409 PRODUTO_TEM_PEDIDOS quando já entrou num pedido) e foto: `DELETE /produtos/:id/imagem`.
//   O contrato não traz um campo que diga antes se o produto pode sair de vez; se vier `pode_excluir_definitivo: false`, o botão some.

/** Pode excluir? Sem o campo (back antigo ou tela sem login carregado), mostra os botões e o back decide. */
export const podeExcluir = (u: Pick<Usuario, 'pode_excluir'> | null | undefined) => u === undefined || (!!u && u.pode_excluir !== false);

export const comSenha = (senha: string) => ({ senha_confirmacao: senha });

export const ROTA_EXCLUIR_PRODUTO = (id: number | string) => `/produtos/${id}/definitivo`;
export const ROTA_FOTO_PRODUTO = (id: number | string) => `/produtos/${id}/imagem`;

const GENERICA = 'Algo deu errado. Tente novamente.';

/** Mensagem clara para cada recusa da exclusão. */
export function mensagemErroExclusao(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'Senha incorreta. Confira e digite de novo.';
    if (e.status === 403) return 'Você não tem permissão para excluir. Peça a quem gerencia a equipe.';
    if (e.status === 409) return e.message && e.message !== GENERICA ? e.message : 'Não dá para excluir: ainda está em uso.';
    if (e.status === 429) return e.message && e.message !== GENERICA ? e.message : 'Muitas tentativas com a senha errada. Tente de novo em alguns minutos.';
  }
  return errorMessage(e);
}
