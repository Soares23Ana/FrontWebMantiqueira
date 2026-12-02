// Contatos padrão da empresa: valem quando o campo correspondente está vazio no CMS.
// Usados pelo rodapé da loja e pela tela de Contatos do gestor, para nunca divergirem.
export const CONTATO_PADRAO = {
  telefone: '(19) 3638-1010',
  whatsapp: '(19) 99672-7161',
  email: 'ecommerce@dmantiqueira.com.br',
  horario: 'Seg a sex, das 7h45 às 18h00',
} as const;

/** Razão social do "©" do rodapé quando "Nome da empresa" está vazio em Configurações. */
export const EMPRESA_PADRAO = 'Mantiqueira Distribuidora de Produtos de Higiene LTDA';

// Contatos de demonstração gravados pelo seed do back (scripts/seed-demo.js): se ainda estiverem lá, o gestor avisa.
export const CONTATOS_DEMO: Record<string, string> = {
  whatsapp: '5519999990000',
  telefone_contato: '1936330000',
  email_contato: 'atendimento@mantiqueira-exemplo.com.br',
};
/** Algum contato ainda é o de exemplo do seed? (compara só os dígitos dos telefones) */
export function temContatoDeExemplo(valores: Record<string, string | null | undefined>): boolean {
  const limpo = (k: string, v: string) => (k === 'email_contato' ? v.trim().toLowerCase() : v.replace(/\D/g, ''));
  return Object.entries(CONTATOS_DEMO).some(([k, demo]) => !!valores[k] && limpo(k, valores[k]!) === demo);
}

/** "5519996727161" → "19996727161" (sem o DDI 55, para exibir). */
export const whatsappNumber = (digits: string) => (digits.startsWith('55') ? digits.slice(2) : digits);
