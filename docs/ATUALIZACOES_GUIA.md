# Atualizações para o Guia do front-end (PDF)

Lista curta, por seção do guia, do que mudou no site. Use para atualizar o PDF.

## Acessos de teste

- A senha dos usuários de teste não aparece mais no guia nem no README: ela é mostrada no terminal ao rodar `npm run seed:dev` no back-end.
- Usuários de teste são só para desenvolvimento.

## Entrar (login)

- O campo continua se chamando "CNPJ" (exemplo `00.000.000/0000-00`), sem citar e-mail.
- Agora é texto livre: nada é "comido" enquanto se digita. A máscara do CNPJ só aparece ao sair do campo, e só se o CNPJ for válido.
- Colar um CNPJ com pontos e barra funciona.
- Erro de CNPJ (ou e-mail) ou senha: sempre "CNPJ ou senha incorretos.". Muitas tentativas: "Muitas tentativas de login. Aguarde alguns minutos e tente de novo."

## Catálogo e produto

- Visitante só consulta. Coração, "Adicionar ao carrinho", carrinho, favoritos e checkout levam ao login e voltam para a página.
- Não existe mais carrinho de visitante guardado no navegador.
- Nova ordenação "Mais pedidos" (para todos).
- Cliente logado: filtro "Já comprei" e ordenação "Meus mais pedidos".
- Celular: 2 produtos por linha e filtros numa gaveta ("Filtrar", com "Aplicar" e "Limpar").
- Quantidade (produto e carrinho): pode digitar ou colar; ao sair do campo ou apertar Enter, arredonda para o múltiplo de venda e avisa ("Ajustamos para 120 (vendido em múltiplos de 12)"). Máximo 100.000 por item.

## Página inicial

- Cliente que já comprou vê a faixa "Seus mais pedidos" com "Ver todos".
- Textos trocados: saíram "Frete grátis em SP", "Pedidos a partir de R$ 265,00" e "+ de 2.000 itens" (a empresa precisa confirmar os novos).
- Celular: abertura sem efeito de rolagem e com altura pelo conteúdo; painéis das marcas um embaixo do outro.

## Carrinho

- Quantidade editável no campo, além dos botões − e +.
- Celular: barra fixa "Ver carrinho (N itens)" no rodapé; o botão do WhatsApp sobe para não ficar em cima.

## Finalizar pedido (checkout)

- Data de entrega: lista de datas (dias úteis a partir do prazo mínimo), como "qui., 03/12", ou "Sem preferência". Abaixo: "Data desejada: a Mantiqueira confirma o prazo com você."
- Sem estoque suficiente: "Não temos essa quantidade disponível agora. Reduza a quantidade ou fale com a equipe." O campo começa no menor múltiplo de venda; continuam "Remover" e o botão do WhatsApp da loja.

## Minha conta

- Nova aba "Notificações": avisos dos pedidos (pedido, mensagem, data, lida/não lida). Abrir marca como lida; "Marcar todas como lidas"; link para o pedido.
- Sino com o número de não lidas no cabeçalho da loja e na aba "Notificações".

## Gestor: cabeçalho e Painel

- Sino de avisos no cabeçalho com o total: estoque baixo, pedidos parados, novos cadastros e pedidos de nova senha. Cada aviso abre a tela já filtrada.
- Card "Avisos" no Painel com a mesma lista.

## Gestor: Pedidos

- Filtro e etiqueta "Parado" (pedido sem andar há mais horas do que o configurado).
- Botão "Avançar" direto na lista (pede confirmação).
- Depois de avançar ou cancelar: "Avisar o cliente no WhatsApp?". O botão abre o WhatsApp do cliente com a mensagem pronta. Cliente sem telefone válido: aparece uma mensagem explicando.
- Selo "Cliente avisado" / "Cliente ainda não avisado" em cada pedido.
- "Imprimir pedido" no detalhe: folha com número, data, cliente (nome, CNPJ, telefone), endereço, data desejada, observação, itens (SKU, produto, quantidade) e "Separado por".
- "Lista de separação": soma por produto dos pedidos em "Aguardando Separação" e/ou "Em Separação", com caixa para marcar, total e de quais pedidos vem. Imprime ou salva em PDF pelo navegador.
- Celular: a lista vira cartões com "Avançar" e "Detalhes".

## Gestor: Métricas

- Indicadores principais comparados com o período anterior de mesma duração (seta e %).
- "Exportar CSV" em cada tabela.
- "Clientes sem comprar": último pedido e botão de WhatsApp com mensagem pronta.
- Nova tabela "Produtos parados" (30, 60 ou 90 dias sem pedido).

## Gestor: Configurações

- Novos campos em "Regras do sistema": "Horas para considerar um pedido parado" (1 a 720) e "Prazo mínimo de entrega em dias úteis" (1 a 15).

## Decisões do projeto (texto para o guia)

- Valores financeiros continuam fora do escopo.
- Cadastro automático, sem aprovação.
- Carrinho, favoritos e pedido só com login.
- Aviso ao cliente em duas camadas: notificação no site + WhatsApp semiautomático (a equipe toca no botão e envia).
- API oficial do WhatsApp fica como evolução futura.

## Testes

- O front tem testes automáticos (Vitest + Testing Library): `npm test`. Eles rodam sem o back-end.

---

# Etapa 2: importação completa, fotos e código de barras

## Gestor: Importação (tela nova)

A tela **Importação** agora tem três abas: **Importar**, **Mapas do ERP** e **Histórico**.

### Passo a passo da importação (aba "Importar")

1. **Enviar arquivos.** Escolha (ou arraste) a planilha da empresa (.xlsx ou .csv). Se tiver fotos, junte todas num arquivo .zip (até 200 MB). Cada foto deve ter no nome o código do produto (SKU) ou o código de barras, por exemplo `110606.jpg` ou `7896007554560.jpg`. A opção "Substituir fotos que já existem" vem desligada. Clique em **Analisar arquivos**: aparece a barra de envio, e dá para cancelar.
2. **Conferir a prévia.** Nada foi gravado ainda. A tela mostra quantos produtos são novos, quantos serão atualizados, quantos não mudam, quantos têm problema, quantas fotos foram encontradas, quantos produtos ficarão sem foto e quantos produtos novos entram sem estoque. Se o site não souber se a coluna CATEGORIA é a do sistema da empresa ou a do site, ele pergunta. Na tabela dá para filtrar (Novos, Atualizados, Com erro, Nome a revisar, Sem foto) e corrigir o nome que vai para o site direto na linha. As linhas com problema aparecem com o número da linha, e o relatório pode ser baixado.
3. **Resolver pendências (pode pular).** Para cada categoria do sistema da empresa sem lugar no site, escolha a categoria do site (com busca) ou crie uma nova. Para cada fabricante, escolha a marca ou crie uma nova. Para cada abreviação, escreva o que ela quer dizer (ex.: "RP." = "Fralda Geriátrica"). Cada escolha fica salva na hora e vale para as próximas importações. Ao terminar um bloco, a prévia é refeita. Dá para confirmar sem resolver tudo: produtos sem categoria ficam avisados no painel.
4. **Confirmar.** Clique em **Importar agora**. A barra mostra o andamento (produtos e depois fotos). Pode sair da tela: a importação continua. No fim aparecem o resultado e os atalhos "Ver produtos sem foto", "Ver produtos sem categoria" e "Baixar relatório". **Desfazer esta importação** volta os dados do catálogo e remove os produtos e fotos criados por ela; o estoque não muda.

Se ficou uma análise sem confirmar, ao abrir a tela aparecem "Continuar a análise anterior" e "Descartar".

### Regras (para o guia)

- A planilha manda: o que está preenchido substitui; o que está vazio nunca apaga.
- A subcategoria da planilha vale; sem ela, o mapa do ERP deduz.
- Pendências não travam a importação.
- Preço e custo da planilha são ignorados (valores financeiros fora do escopo).

### Aba "Mapas do ERP"

- **Categorias:** nome no ERP, categoria e subcategoria do site, total de produtos e selo "Pendente". Filtro "Só pendentes", edição na linha e "Aplicar aos produtos sem categoria".
- **Fabricantes:** mesmo jeito, escolhendo uma marca existente ou criando uma nova.
- **Abreviações:** abreviação, o que quer dizer e o tipo (Expandir, Ambígua ou Minúscula). Adicionar, editar e excluir.
- Link direto: `/gestor/importacao?aba=mapas`.

### Aba "Histórico"

- Lista das importações completas (abrir continua de onde parou).
- "Modo avançado: carga rápida de planilha": o envio antigo, só da planilha, com simulação e carga completa.
- Histórico das sincronizações automáticas (catálogo e estoque), como antes.

## Fotos

- Produto sem foto aparece com a **imagem padrão** ("Sem foto") em toda a loja (cartão, página do produto, carrinho, finalizar pedido, favoritos, marca e busca) e no gestor, onde também ganha o selo "Sem foto".
- **Produtos:** chips "Sem foto" e "Sem categoria" com contagem; botão "Exportar lista sem foto" (planilha com SKU, código de barras, nome, marca e categoria).
- **Fotos em lote:** o nome do arquivo pode ser o SKU ou o código de barras.
- Sino de avisos: novos avisos "Produtos sem foto", "Produtos sem categoria", "Mapas do ERP pendentes" e "Importação aguardando".

## Código de barras

- Campo "Código de barras (EAN)" no cadastro e na edição do produto: só números, de 8 a 14 dígitos.
- Aparece embaixo do SKU na lista de produtos e na folha de impressão do pedido.
- A busca de Produtos encontra pelo código de barras.

# Etapa de fechamento do front-end

## Todas as telas do gestor

- Os parágrafos de explicação embaixo dos títulos saíram. A explicação foi para o botão **"?"** no canto de baixo (painel de ajuda com perguntas; teclado: setas, Home/End e Esc).
- **Selos de número** iguais em todo o gestor: "99+" a partir de 100, nunca com 0, e a dica com o texto completo ao passar o mouse. **Vermelho** = novidade desde a última visita; **laranja** = pendência que continua até alguém tratar.
- **Menu:** Pedidos (vermelho) conta os pedidos ainda não abertos; Produtos (vermelho) mostra só os produtos novos para repor desde a última visita à tela ("+2"), e some ao entrar em Produtos; Clientes (laranja) conta os pedidos de nova senha pendentes; Carrinhos (laranja) os que ainda não receberam contato.
- **Sino:** o número é a quantidade de avisos; cada linha traz número e motivo ("13 produtos para repor estoque") e abre a tela certa. "Marcar como vistos" esconde o número até surgir um aviso novo.
- **Ações rápidas** (ativar/desativar, avançar pedido, encerrar campanha, bloquear cliente): a tela muda na hora, mostra "salvando" e um ✓; o aviso traz **"Desfazer"**; se der erro, volta como estava. A linha desativada fica na lista, apagada e com "Inativo".
- Botões só com ícone têm dica ao passar o mouse; no celular, todo toque tem pelo menos 44 px.

## Painel

- Cartão **"Aguardando separação"** (no lugar de "Pedidos pendentes"), que abre Pedidos já nessa etapa; "Estoque baixo" e "Gerenciar" abrem "Repor estoque".

## Pedidos

- Faixa de etapas sem bolinhas coloridas; só "Aguardando Separação" ganha destaque quando tem pedidos. "Cancelados" é o último cartão, pequeno.
- Etapa, "novos" e "parados": uma visão por vez. Os selos explicam o que contam na dica.
- Lista vazia: "Nenhum pedido com esses filtros" + "Limpar filtros" (ou "Nenhum pedido ainda").

## Importação

- Passos **1. Enviar, 2. Conferir, 3. Ajustar, 4. Concluir**, sem abas no topo. A conferência começa pelo semáforo **Tudo certo / Atenção / Precisa de você**.
- "Mapas do ERP" virou **"Traduções do sistema da empresa"**; "Histórico" virou **"Importações anteriores"** (links no rodapé da tela). Faixa amarela quando há categorias sem lugar no site.

## Clientes

- Chips Todos, Novos (7 dias), Sem CNPJ validado, Com pedido de senha e **Inativos**; cartão "N clientes pediram nova senha" com "Ver pedidos"; ações da linha no menu "⋯".

## Métricas

- Um menu **Exportar** com os 4 CSVs; atalhos de período; "vs. período anterior" com as datas na dica; "Sem dados no período".

## Conteúdo > Página inicial (nova aba)

- Edita a **abertura** (título, subtítulo, botão e 3 fotos), a **faixa** (título e 3 imagens), os **benefícios** (3) e os **painéis de marca** (ordem, liga/desliga, texto, foto e cor da paleta). Pré-visualização ao lado, contador de caracteres, "Salvar" com confirmação e "Restaurar padrão". Campo vazio usa o texto padrão.

## Loja

- Home: a seção "Destaques" ficou só com o título e o botão "Ver todos os N produtos" (as categorias ficam na barra do topo).
- Painéis de marca: o nome não mostra mais uma sobra cortada (ex.: "Risqué") e nomes longos ("Kimberly-Clark") diminuem para caber, sem quebrar no hífen.
- Rodapé: lê telefone, WhatsApp, e-mail e horário das Configurações e, se preenchidos, nome da empresa, endereço, CNPJ e Instagram. Ano do "©" automático.

## Configurações

- Campos opcionais **nome da empresa, endereço, CNPJ e Instagram**, pré-visualização do rodapé e o aviso "Estes contatos são de exemplo. Troque pelos reais." enquanto forem os do seed.

## Saúde do sistema

- Resumo "Tudo funcionando" ou "N tarefas precisam de atenção", três cartões (Banco, Fotos, Tarefas), tarefas em linhas simples com nome em português e "Última vez / Próxima" no horário de Brasília, "Detalhes" recolhido e as 5 sincronizações mais recentes com "Ver histórico completo".

# Tarefas finais do front-end

## Importação > Traduções do sistema da empresa

- Nova sub-aba **"Marcas por palavra"**: se o nome do produto tem a palavra, ele vai para a marca escolhida (ex.: "HUGGIES" → Huggies).
- Tabela com palavra, marca, prioridade e a chave **Ligada**. "Nova regra", e no menu "⋯" "Editar" e "Excluir".
- Depois de criar, editar ou ligar uma regra, aparece **"Aplicar aos produtos"** só naquela linha, para atualizar os produtos que já existem.
- Se o nome tiver duas palavras com regra, vale a de **prioridade** maior.
- Ajuda no botão "?" da Importação, com link direto para a sub-aba.

## Importação > Conferir

- Embaixo da marca de cada linha aparece a origem: **"da planilha"**, **"pela palavra no nome"** ou **"pelo fabricante"**.
- O resumo diz quantas marcas novas a importação cria ("4 marcas novas") e, quando o sistema informa, quais são (ex.: "2 marcas novas: Huggies e Bic").

## Clientes e Painel

- O chip **Inativos** agora é filtrado pelo servidor.
- O cartão **"Clientes ativos"** do Painel abre a lista só com os ativos (etiqueta "Só ativos", que pode ser removida).

## Pedidos, Clientes e Painel

- Se os números (contagens) não carregarem, a tela continua funcionando: os números somem e aparece **"Não deu para carregar os números. Tentar de novo"**.

# Avisos de contas e contatos de exemplo

- O sino e o cartão **"Avisos"** do Painel trazem dois avisos novos:
  - **"N contas de exemplo na equipe"**: leva para **Equipe**.
  - **"N contatos de exemplo nas configurações"**: leva para **Configurações**.
- Se o sistema mandar um aviso que a tela ainda não conhece, ele aparece com o texto que veio e leva para o Painel; o resto da lista continua normal.

# Exclusão com senha

- Toda exclusão pede a **sua senha** numa janela: "Digite a sua senha para excluir". Vale para banner, pop-up, bloco, campanha, categoria, marca, traduções, nota, foto de produto e produto.
- Se a senha estiver errada, a janela avisa e deixa tentar de novo. Se você não tiver permissão, ou se o item ainda estiver em uso, a janela explica o motivo.
- **Equipe:** nova chave **"Pode excluir"**, ao lado de "Gerencia a equipe". Só quem gerencia a equipe vê e muda essa chave.
- Quem não pode excluir não vê os botões de excluir.
- **Produtos:** para tirar da vitrine, continue usando a chave **Ativo**. **"Excluir definitivamente"** só aparece quando o sistema permite (por exemplo, produto que nunca foi pedido). Na edição, **"Remover foto"** volta o produto para a imagem padrão.

# Cor livre nos painéis de marca

- Em **Conteúdo > Página inicial > Painéis de marca**, além das 6 cores, há o círculo **"Outra cor"**. Escolha no seletor ou digite o código (ex.: **#1F5C3A**).
- O texto do painel fica claro ou escuro sozinho, conforme a cor. Se a cor deixar o texto difícil de ler, aparece um aviso (dá para salvar mesmo assim).
- A prévia ao lado mostra o painel com a cor na hora. No modo noturno, a loja mostra a cor com um degradê.
