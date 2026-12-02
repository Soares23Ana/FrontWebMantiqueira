/** Telefone só com dígitos e com o 55 na frente (sem duplicar). null se não tiver DDD + número. */
export function telefoneWhats(tel: string | null | undefined): string | null {
  const d = (tel ?? '').replace(/\D/g, '');
  if (d.length < 10) return null;
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
}

/** Link wa.me com a mensagem pronta. */
export function linkWhatsApp(fone: string, mensagem: string): string {
  return `https://wa.me/${fone}?text=${encodeURIComponent(mensagem)}`;
}

/** Abre um link externo em nova aba, sem dar à outra página acesso a esta. */
export function abrirEmNovaAba(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
