import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

let config: Record<string, string | null> | null = null;
vi.mock('../context/StoreContext', () => ({ useStore: () => ({ config }) }));

import { CONTATO_PADRAO, EMPRESA_PADRAO, temContatoDeExemplo } from '../data/contato';
import Footer, { dadosRodape } from './Footer';

describe('Rodapé', () => {
  it('sem configurações: os padrões da empresa e o ano atual no ©; sem endereço, CNPJ ou Instagram', () => {
    config = null;
    render(<Footer />);
    expect(screen.getByText(`Telefone: ${CONTATO_PADRAO.telefone} · WhatsApp: ${CONTATO_PADRAO.whatsapp}`)).toBeInTheDocument();
    expect(screen.getByText(`${CONTATO_PADRAO.email} · ${CONTATO_PADRAO.horario}`)).toBeInTheDocument();
    expect(screen.getByText(`© ${new Date().getFullYear()} ${EMPRESA_PADRAO}`)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Instagram' })).not.toBeInTheDocument();
    expect(screen.queryByText(/CNPJ/)).not.toBeInTheDocument();
  });

  it('campos preenchidos de GET /configuracoes/publicas; vazio cai no padrão campo a campo', () => {
    config = {
      telefone_contato: '1936331234', whatsapp: '5519988887777', email_contato: '', horario_atendimento: null,
      nome_empresa: 'Distribuidora Exemplo LTDA', endereco_empresa: 'Rua A, 10, Centro, São João da Boa Vista - SP',
      cnpj_empresa: '11222333000181', instagram_url: 'https://instagram.com/mantiqueira',
    };
    render(<Footer />);
    expect(screen.getByText('Telefone: (19) 3633-1234 · WhatsApp: (19) 98888-7777')).toBeInTheDocument();
    expect(screen.getByText(`${CONTATO_PADRAO.email} · ${CONTATO_PADRAO.horario}`)).toBeInTheDocument();
    expect(screen.getByText('Rua A, 10, Centro, São João da Boa Vista - SP')).toBeInTheDocument();
    expect(screen.getByText(`© ${new Date().getFullYear()} Distribuidora Exemplo LTDA · CNPJ 11.222.333/0001-81`)).toBeInTheDocument();
    const insta = screen.getByRole('link', { name: 'Instagram' });
    expect(insta).toHaveAttribute('href', 'https://instagram.com/mantiqueira');
    expect(insta).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('o ano do © é automático', () => {
    expect(dadosRodape(null, 2031).ano).toBe(2031);
    expect(dadosRodape(null).ano).toBe(new Date().getFullYear());
  });

  it('reconhece os contatos de exemplo do seed', () => {
    expect(temContatoDeExemplo({ whatsapp: '5519999990000' })).toBe(true);
    expect(temContatoDeExemplo({ telefone_contato: '(19) 3633-0000' })).toBe(true);
    expect(temContatoDeExemplo({ email_contato: 'Atendimento@mantiqueira-exemplo.com.br ' })).toBe(true);
    expect(temContatoDeExemplo({ whatsapp: '5519996727161', email_contato: '' })).toBe(false);
  });
});
