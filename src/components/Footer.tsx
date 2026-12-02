import { useStore } from '../context/StoreContext';
import { formatPhone } from '../utils/format';
import { formatCnpj } from '../utils/cnpj';
import Logo from './Logo';
import { CONTATO_PADRAO, EMPRESA_PADRAO, whatsappNumber } from '../data/contato';
import type { ConfiguracoesPublicas } from '../types';

type Config = Partial<ConfiguracoesPublicas> | null | undefined;
const preenchido = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Conteúdo do rodapé a partir das configurações públicas: campo vazio usa o padrão; os opcionais só aparecem preenchidos. */
export function dadosRodape(config: Config, ano = new Date().getFullYear()) {
  const whats = preenchido(config?.whatsapp);
  const tel = preenchido(config?.telefone_contato);
  return {
    telefone: tel ? formatPhone(tel) : CONTATO_PADRAO.telefone,
    whatsapp: whats ? formatPhone(whatsappNumber(whats.replace(/\D/g, ''))) : CONTATO_PADRAO.whatsapp,
    email: preenchido(config?.email_contato) ?? CONTATO_PADRAO.email,
    horario: preenchido(config?.horario_atendimento) ?? CONTATO_PADRAO.horario,
    empresa: preenchido(config?.nome_empresa) ?? EMPRESA_PADRAO,
    endereco: preenchido(config?.endereco_empresa),
    cnpj: preenchido(config?.cnpj_empresa) ? formatCnpj(config!.cnpj_empresa!) : null,
    instagram: preenchido(config?.instagram_url),
    ano,
  };
}

/** O rodapé em si (também usado na pré-visualização de Gestor > Configurações). */
export function ConteudoRodape({ config, ano }: { config: Config; ano?: number }) {
  const d = dadosRodape(config, ano);
  return (
    <>
      <Logo sempreClaro className="mx-auto mb-4 h-14 rounded-box bg-[#fff] px-2 py-1" />
      <p className="text-base font-extrabold">Mantiqueira Distribuidora</p>
      <p className="mt-2 opacity-85">Telefone: {d.telefone} · WhatsApp: {d.whatsapp}</p>
      <p className="break-words opacity-85">{d.email} · {d.horario}</p>
      {d.endereco && <p className="mt-2 break-words opacity-85">{d.endereco}</p>}
      {d.instagram && (
        <p className="mt-2">
          <a href={d.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-extrabold underline underline-offset-2 hover:opacity-90">
            Instagram
          </a>
        </p>
      )}
      <p className="mt-2 break-words opacity-85">© {d.ano} {d.empresa}{d.cnpj ? ` · CNPJ ${d.cnpj}` : ''}</p>
    </>
  );
}

// Tudo vem de GET /configuracoes/publicas; enquanto não carrega (ou com campo vazio), vale o padrão da empresa.
export default function Footer() {
  const { config } = useStore();
  return (
    <footer className="bg-brand px-5 py-12 text-center text-sm text-white">
      <ConteudoRodape config={config} />
    </footer>
  );
}
