import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

export const SENHA_TESTE = 'minha-senha';

/** Preenche a janela "Digite a sua senha para excluir" e confirma. Devolve a janela. */
export async function confirmarComSenha(senha = SENHA_TESTE, botao: RegExp | string = /^(Excluir|Restaurar padrão|Remover foto|Excluir definitivamente)$/) {
  const janela = await screen.findByRole('dialog', { name: 'Digite a sua senha para excluir' });
  await userEvent.type(within(janela).getByLabelText(/Sua senha/), senha);
  await userEvent.click(within(janela).getByRole('button', { name: botao }));
  return janela;
}
