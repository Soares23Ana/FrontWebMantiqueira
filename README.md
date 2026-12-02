# Mantiqueira Distribuidora: front-end

Site de pedidos B2B da **Mantiqueira Distribuidora**, feito como Projeto Integrador da Unifeob (equipe 5). É a parte que as pessoas veem no navegador: a **loja** para os lojistas e a **área do gestor** para a equipe da empresa. Ele conversa com a API [BackMantiqueiraWeb](https://github.com/Soares23Ana/BackMantiqueiraWeb) em `/api/v1`.

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Tecnologias](#tecnologias)
3. [Como rodar](#como-rodar)
4. [Acessos de teste](#acessos-de-teste)
5. [Rotas](#rotas)
6. [Como o front conversa com a API](#como-o-front-conversa-com-a-api)
7. [Estrutura do projeto](#estrutura-do-projeto)
8. [Decisões do projeto](#decisões-do-projeto)
9. [Limitações conhecidas](#limitações-conhecidas)
10. [Documentação relacionada](#documentação-relacionada)

## Funcionalidades

### Loja do cliente

- **Home dirigida pelo painel de conteúdo:** banners com destino (produto, categoria, marca, campanha ou link), pop-up, campanhas ativas com selo, destaques, aviso do topo e botão de WhatsApp. O cliente logado que já comprou vê a faixa **"Seus mais pedidos"** (com "Ver todos").
- **Catálogo:** busca sem acento com sugestões enquanto digita, filtros por categoria e subcategoria (2 níveis), marca, campanha e disponibilidade, ordenação (inclusive **"Mais pedidos"**) e paginação. O cliente logado ainda tem o filtro **"Já comprei"** e a ordenação **"Meus mais pedidos"**. O estado fica no endereço da página, então o botão voltar do navegador funciona e o link pode ser compartilhado. No celular, a grade tem 2 colunas e os filtros abrem numa gaveta ("Filtrar", com "Aplicar" e "Limpar").
- **Produto:** foto com zoom, descrição, destaques e quantidade que respeita a embalagem de venda (múltiplo de venda). O campo de quantidade aceita digitar e colar livremente; ao sair do campo (ou com Enter) arredonda para o múltiplo mais próximo e avisa ("Ajustamos para 120 (vendido em múltiplos de 12)"). Limite de 100.000 por item, como a API.
- **Consulta aberta, compra com login:** catálogo, marcas e produtos são públicos. Carrinho, favoritos e checkout exigem login de cliente: quem não entrou é levado para a tela de login ao tocar no coração, em "Adicionar ao carrinho" ou nos ícones do cabeçalho (ou ao abrir `/carrinho`, `/favoritos` e `/checkout`), e volta para a página em que estava. Carrinho e favoritos ficam só na conta (valem em qualquer aparelho); nada fica guardado no navegador.
- **Carrinho:** quantidade editável (além dos botões − e +), com a mesma regra do múltiplo. No celular, uma barra fixa "Ver carrinho (N itens)" aparece para o cliente com itens.
- **Modo noturno:** botão de sol e lua no cabeçalho da loja e do gestor. Sem escolha salva, segue o tema do sistema; a escolha fica guardada no navegador.
- **Cadastro e entrada:** campo único rotulado "CNPJ", em texto livre (a máscara só entra ao sair do campo, se for um CNPJ válido). No cadastro, mostra o nome da empresa na Receita ao completar o CNPJ e preenche o endereço ao completar o CEP.
- **Checkout:** escolha de endereço, data desejada (lista de dias úteis vinda da API, a partir do prazo mínimo, como "qui., 03/12", ou "Sem preferência") e observação. Se algum item tiver problema, mostra todos de uma vez. Sem estoque suficiente: "Não temos essa quantidade disponível agora. Reduza a quantidade ou fale com a equipe.", com campo começando no menor múltiplo de venda, "Remover" e o WhatsApp da loja (a API não informa o estoque exato).
- **Minha conta:** pedidos com linha do tempo e histórico, "Repetir pedido", cancelamento com motivo, **notificações** (sino com o número de não lidas no cabeçalho e no menu da conta; abrir marca como lida; "Marcar todas como lidas"; link para o pedido), perfil, endereços e troca de senha.

### Área do gestor (`/gestor`)

| Tela | O que a equipe faz |
| --- | --- |
| Painel | Cartões que abrem exatamente a lista que contam: **Aguardando separação** (`/gestor/pedidos?status=Aguardando Separação`), **Estoque baixo** (`?atencao=repor`), **Clientes ativos** (`/gestor/clientes?ativo=true`) e novos cadastros (`?novos=7`); pedidos para separar, alertas de reposição ("Gerenciar" abre "Repor estoque") e o card **Avisos** (a mesma lista do sino) |
| Central de avisos | Sino no cabeçalho: o número é a **quantidade de avisos** (linhas), com a dica "N avisos". Cada linha traz número e motivo ("13 produtos para repor estoque", "4 pedidos parados", "73 produtos sem foto") e leva para a tela já filtrada (`/gestor/produtos?atencao=repor`, `?atencao=sem_foto`, `?atencao=sem_categoria`, `/gestor/pedidos?parado=true`, `/gestor/clientes?novos=7`, `/gestor/clientes?senha=pendente`, `/gestor/importacao?aba=mapas`, `/gestor/equipe` para **contas de exemplo** (`contas_exemplo`), `/gestor/configuracoes` para **contatos de exemplo** (`contatos_exemplo`)). Linhas resolvidas somem; aviso sem `quantidade` aparece com o título curto, sem número. A resposta de `GET /painel/avisos` é conferida antes de usar (`lerAvisos` em `src/utils/avisos.ts`): itens inválidos são ignorados e um **tipo desconhecido** mostra o texto do back com link para o Painel (`/gestor`), sem quebrar a tela. **"Marcar como vistos"** esconde o selo até surgir um aviso novo ou um aviso crescer (guardado no navegador, por usuário) |
| Pedidos | Só o título. Faixa de etapas com nome e número grande (só "Aguardando Separação" ganha um destaque suave quando tem pedidos) e o cartão pequeno **Cancelados** no fim. **Etapa, "novos" e "parados" são visões exclusivas** (escolher uma desliga as outras); os selos "N novo(s)" e "N parados" explicam na dica o que contam (as horas vêm de `horas_pedido_parado`). Estado vazio "Nenhum pedido com esses filtros" com "Limpar filtros" (sem filtro: "Nenhum pedido ainda"); sem paginação quando não há itens. Avança o andamento (também direto na lista, com confirmação e ✓), cancela com motivo, exporta CSV, imprime e monta a **Lista de separação**; depois de avançar ou cancelar, oferece **"Avisar o cliente no WhatsApp?"**. Números da faixa e dos selos respeitam período e busca e se atualizam depois de avançar, cancelar ou abrir um pedido |
| Produtos | Abas sublinhadas, barra única de busca (nome, SKU ou código de barras), categoria, estoque e ordenação, e chips de atenção "Repor estoque", "Sem foto" e "Sem categoria" com contagem ("Repor estoque" e a opção "Últimas unidades" usam a mesma regra do selo do menu: ativo e estoque <= mínimo; "Sem foto" e "Sem categoria" são filtros da API). "Exportar lista sem foto" baixa um CSV com SKU, código de barras, nome, marca e categoria. Cadastra e edita com foto, código de barras (EAN, 8 a 14 dígitos), categoria e subcategoria, ajusta o estoque com observação, vê o histórico, envia fotos em lote (ZIP com fotos nomeadas pelo SKU ou pelo código de barras) e gerencia categorias (2 níveis) e marcas |
| Importação | Fluxo guiado em 4 passos (1. Enviar, 2. Conferir, 3. Ajustar, 4. Concluir), sem abas no topo. A conferência abre com o **semáforo** "Tudo certo / Atenção / Precisa de você" e os detalhes só ao clicar. Na prévia, a marca de cada linha mostra a origem pelo campo `origem_marca` (`planilha` = "da planilha"; `regra_nome`, ou o antigo `palavra_nome`, = "pela palavra no nome"; `mapa_fabricante` e `fabricante` = "pelo fabricante"; sem o campo, só a marca), e o resumo mostra "N marcas novas" (`marcas_criadas`) com os nomes quando vier `marcas_criadas_nomes`. Faixa amarela "N categorias ainda sem lugar no site" com "Resolver". No rodapé, **Traduções do sistema da empresa** (`?aba=mapas`: categorias sem lugar com escolha na linha, fabricantes, **marcas por palavra** e abreviações, ações no menu "⋯"; `&tipo=marcas-nome` abre direto as marcas por palavra) e **Importações anteriores** (`?aba=historico`). "ERP" virou "sistema da empresa" em todas as telas |
| Clientes | Busca larga, Exportar (só o ícone), cartão "N clientes pediram nova senha" com **Ver pedidos**, chips com as contagens de `GET /clientes/contagens` (Todos, Novos (7 dias), Sem CNPJ validado, Com pedido de senha, Inativos), linha de resultado com "Limpar filtros" e filtros na URL (`busca`, `novos=7`, `sem_cnpj=true`, `senha=pendente`, `ativo=false` para o chip Inativos, `ativo=true` para "Só ativos", vindo do Painel, `ordenar`; o antigo `inativos=true` ainda funciona). O filtro de ativo é feito pelo servidor (`GET /clientes?ativo=`). Ações da linha no menu **"⋯"** (ver e editar, redefinir senha, bloquear/liberar), com ✓ e "Desfazer"; a linha bloqueada fica na lista, esmaecida e com "Inativo" |
| Carrinhos abandonados | Vê quem deixou itens parados, chama pelo WhatsApp e registra o contato |
| Conteúdo (CMS) | Banners (com destino), pop-up e a aba **Página inicial**: abertura (título, subtítulo, botão com destino e 3 fotos flutuantes), faixa (título e 3 imagens), benefícios (3 itens) e **painéis de marca** (lista reordenável com setas, liga/desliga, texto de até 140 caracteres, foto enviada ou de um produto da marca e cor de uma paleta fechada). Cada seção tem pré-visualização, contador de caracteres, "Salvar" com confirmação e "Restaurar padrão"; campo vazio usa o texto padrão do código. A aba "Blocos de texto" continua escondida (`MOSTRAR_BLOCOS` em `Cms.tsx`) |
| Campanhas | Cria selo, período e produtos, e encerra campanhas |
| Métricas | Atalhos de período (Hoje, 7, 30 e 90 dias, Este mês, Personalizado), comparação "▲ x% vs. período anterior" (datas na dica), um menu **Exportar** com os 4 CSVs, blocos na ordem: números, funil, pedidos por dia, "Precisa de ação" (clientes sem comprar, produtos parados, buscas sem resultado), mais pedidos e mais vistos, banners/campanhas e ciclo do pedido. "Sem dados no período" quando vazio; nomes longos cortados com o nome inteiro na dica |
| Equipe | Cria e desativa usuários da equipe (só para quem tem a marca de gerenciar a equipe) e gera o link de redefinição de senha dentro da janela "Editar usuário" (não para a própria conta nem para usuário inativo) |
| Atividade da equipe | Consulta o registro de auditoria (`GET /auditoria`): quem fez o quê e quando, com filtro por tipo de item e por período, e o resumo "campo: antes → depois". Pedidos de nova senha feitos pelo cliente aparecem como "Cliente (pelo site)" e ações do terminal do servidor como "Servidor (terminal)" |
| Saúde do sistema | Estado geral, três cartões (Banco, Fotos, Tarefas), avisos só quando existem, **Tarefas automáticas** em linhas simples (ponto verde/amarelo/vermelho, nome em português, frequência lida da expressão do servidor, "Última vez: hoje 03:00 · resultado curto · Próxima: 04:00" no horário de Brasília, "Detalhes" recolhido com a descrição e o resultado completo) e as 5 sincronizações mais recentes com "Ver histórico completo" |
| Configurações | Regras internas do sistema e as informações públicas da loja: WhatsApp (com "Testar no WhatsApp"), telefone, e-mail, horário e, opcionais, nome da empresa, endereço, CNPJ e Instagram, com **pré-visualização do rodapé** e o aviso "Estes contatos são de exemplo. Troque pelos reais." enquanto forem os do seed. Aviso do topo com pré-visualização |

## Tecnologias

- **React 18** e **TypeScript** (modo estrito)
- **Vite 6** para o desenvolvimento e o build
- **Tailwind CSS 4** para o visual
- **React Router 6** para as rotas
- **Node.js 20 ou superior** para rodar as ferramentas

## Como rodar

O front precisa da API ligada. Siga as duas partes na ordem.

### 1. Ligar a API

Na pasta do back ([BackMantiqueiraWeb](https://github.com/Soares23Ana/BackMantiqueiraWeb)), crie o arquivo `.env` a partir de `.env.example` (com a senha do seu MySQL e um `JWT_SECRET` de pelo menos 32 caracteres) e rode:

```bash
npm install
npm run migrar          # cria o banco e aplica as migrations
npm run seed:catalogo   # 38 produtos
npm run seed:dev        # usuários de teste
npm run seed:demo       # banners, campanha, contatos e 5 pedidos de exemplo
npm run dev             # API em http://localhost:3000
```

Confira em `http://localhost:3000/saude`: deve mostrar `{"status":"ok","banco":"conectado"}`.

### 2. Ligar o front

Em outro terminal, na pasta do front:

```bash
npm install
npm run dev             # site em http://localhost:5173
```

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Liga o site em modo de desenvolvimento |
| `npm run build` | Verifica os tipos (TypeScript) e gera a versão de produção na pasta `dist` |
| `npm test` | Roda os testes automatizados (Vitest + Testing Library), sem precisar do back |
| `npm run test:watch` | Roda os testes de novo a cada alteração no código |
| `npm run preview` | Mostra a versão de produção no computador |

### Variáveis de ambiente

| Variável | Quando usar | Exemplo |
| --- | --- | --- |
| `VITE_API_PROXY` | Só em desenvolvimento, se a API não estiver na porta 3000 | `http://localhost:3001` |
| `VITE_API_URL` | Em produção, com o endereço público da API | `https://api.exemplo.com.br` |

Em desenvolvimento, o Vite encaminha `/api`, `/arquivos` e `/saude` para `http://localhost:3000`, então o site usa caminhos relativos e não depende de CORS. Para trocar a porta no PowerShell:

```powershell
$env:VITE_API_PROXY="http://localhost:3001"; npm run dev
```

Em produção, rode `npm run build` com `VITE_API_URL` definido e libere o endereço do site em `CORS_ORIGINS` na API. Veja `.env.example`.

## Acessos de teste

Criados por `npm run seed:dev` na API. **A senha aparece no terminal ao rodar o seed** do back-end (ela não fica escrita neste repositório). Esses usuários são só para desenvolvimento: não use em produção.

| Perfil | Login |
| --- | --- |
| Cliente | CNPJ `11.222.333/0001-81` |
| Equipe (gerencia a equipe) | `admin@mantiqueira.com` |
| Equipe | `gerente@mantiqueira.com` e `funcionario@mantiqueira.com` |

A tela de entrada é única e neutra: o campo se chama "CNPJ" e não menciona a equipe nem e-mail. O campo é texto livre e a regra é só o `@`: com `@` é o e-mail da equipe e a pessoa vai para `/gestor`; sem `@` é CNPJ (numérico ou com letras, enviado só com letras maiúsculas e números) e a pessoa vai para "Minha conta". Erro de credencial tem sempre a mesma mensagem ("CNPJ ou senha incorretos.").

## Rotas

| Rota | Tela | Quem acessa |
| --- | --- | --- |
| `/` | Página inicial | Todos |
| `/produtos` e `/categoria/:slug` | Catálogo com busca, filtros e páginas | Todos |
| `/marca/:slug` e `/produto/:id` | Marca e produto | Todos |
| `/entrar` e `/cadastro` | Entrada e criação de conta | Todos |
| `/favoritos`, `/carrinho` e `/checkout` | Favoritos, carrinho e finalizar o pedido | Cliente |
| `/minha-conta/pedidos`, `/notificacoes`, `/perfil`, `/enderecos` e `/senha` | Área do cliente | Cliente |
| `/produtos?campanha=...&subcategoria=...` | Catálogo filtrado por campanha ou subcategoria (os destinos de banner e pop-up apontam para cá) | Todos |
| `/gestor` e `/gestor/...` | Área da equipe (inclui `/gestor/carrinhos`, os carrinhos abandonados) | Equipe |
| `/gestor/equipe` | Gestão da equipe | Equipe com a marca de gerenciar a equipe |
| `/gestor/atividade` | Atividade da equipe (auditoria) | Equipe |
| `/gestor/pedidos/lista-separacao` | Lista de separação para imprimir (sem o menu do gestor) | Equipe |
| `/gestor/pedidos/:id/imprimir` | Pedido para imprimir ou salvar em PDF (abre a impressão sozinha) | Equipe |
| `/gestor/pedidos?parado=true`, `/gestor/produtos?atencao=repor`, `?atencao=sem_foto`, `?atencao=sem_categoria` e `/gestor/clientes?novos=7` | Telas já filtradas (destinos dos avisos do sino) | Equipe |
| `/gestor/importacao` (`?aba=importar`, `?aba=mapas` ou `?aba=historico`) | Importação completa, mapas do ERP e histórico | Equipe |

As rotas protegidas redirecionam: sem login, vão para `/entrar` e voltam depois (o caminho de volta só é aceito se for interno ao site; veja `src/utils/safeRedirect.ts`). Um cliente que abre `/gestor` volta para a página inicial, e alguém da equipe que abre carrinho, favoritos ou checkout vai para `/gestor`.

As telas do gestor são carregadas sob demanda (`React.lazy` em `src/pages/manager/routes.tsx`): quem usa só a loja não baixa o código do painel.

## Como o front conversa com a API

```mermaid
flowchart LR
    P[Pessoa no navegador] --> F[Front-end React]
    F -->|/api/v1 com token| A[API Node.js]
    A --> D[(MySQL)]
    A --> S[CEP e CNPJ]
```

- **Um cliente único** (`src/api/client.ts`) envia o token, lê a resposta em JSON e transforma os erros em um objeto com mensagem, código e campos com problema.
- **Validação em dois lugares:** a tela confere o que dá para saber sem perguntar (campo vazio, CNPJ com dígito errado, senhas diferentes), e a API confere as regras do negócio. Os erros por campo aparecem embaixo do campo certo.
- **Cada resposta tem um comportamento:** 401 leva ao login com "Sua sessão expirou", 409 com itens indisponíveis mostra a lista para ajustar, 422 marca os campos, 429 pede para esperar e 503 deixa a pessoa seguir à mão.
- **Três estados em toda tela que busca dados:** carregando, erro com botão "Tentar de novo" e lista vazia com uma frase clara.
- **A tela se atualiza sozinha** depois de cada operação: contador do carrinho, histórico do pedido, selos do menu do gestor e listas recarregadas. Os contadores (sino do cliente, selos e sino do gestor) são consultados de novo ao trocar de página, sem consultas repetidas no tempo.

## Estrutura do projeto

```text
src/
├── api/client.ts          chamadas à API, token, erros e endereços de imagem
├── context/               sessão (Auth), carrinho e favoritos (Cart), dados públicos (Store), avisos rápidos (Toast) e notificações do cliente (Notifications)
├── hooks/                 useApi (carregando, erro e recarregar), useMediaQuery (celular x computador) e useScroll (efeitos de rolagem)
├── pages/                 telas da loja
│   ├── account/           Minha conta
│   └── manager/           telas do gestor (importacao/: assistente, prévia, pendências, confirmar, mapas do ERP e histórico)
├── components/            peças reutilizáveis (cabeçalho, cartão de produto, campos de formulário)
│   └── manager/           peças do gestor (menu lateral, tabelas, janelas, paginação)
├── data/brands.ts         texto editorial das páginas de marca (o id é o slug da marca na API)
├── utils/                 CNPJ, datas, telefone, CEP, planilhas (csv), quantidade (múltiplo de venda), WhatsApp, comparação de métricas e rótulos da importação
└── types.ts               tipos no formato da API
public/img/                fotos dos produtos de exemplo, logotipo e sem-foto.svg (imagem padrão)
```

## Decisões do projeto

- **Nada financeiro nas telas de dados:** sem preço, total, faturamento ou tabela de preço. A API também não envia valores, porque a equipe do projeto não tem acesso ao financeiro.
- **Visitante e cliente** veem só a disponibilidade e a faixa de estoque ("Disponível", "Últimas unidades", "Mais de 50 disponíveis"). A quantidade exata só chega para a equipe.
- **Status do pedido** iguais aos do back: Aguardando Separação, Em Separação, Saiu para Entrega e Entregue (ou Cancelado, com motivo obrigatório).
- **Nome de exibição:** clientes e pedidos aparecem pela razão social, ou pelo nome do responsável quando não há razão social (`nome_exibicao`).
- **CNPJ com letras:** a Receita Federal emite esse formato desde julho de 2026. A máscara, a validação (módulo 11, com cada caractere valendo o código ASCII menos 48) e o login aceitam letras nas 12 primeiras posições (`src/utils/cnpj.ts`).
- **Consultas de CEP e CNPJ no cadastro** (`GET /cep/:cep` e `GET /cnpj/:cnpj`) são só apoio: se falharem, a pessoa digita à mão e o cadastro continua.
- **Pedido sem duplicar:** o checkout envia uma `Idempotency-Key` (uma por abertura da tela). Um reenvio devolve o mesmo pedido.
- **Troca de senha encerra a sessão:** a API invalida os tokens anteriores, e o front leva de volta ao login com um aviso.
- **Sessão de 8 horas.** Qualquer resposta 401 leva ao login com o aviso de sessão expirada.
- **Valores financeiros fora do escopo:** nenhuma tela mostra preço, total em dinheiro, frete ou pedido mínimo.
- **Cadastro automático, sem aprovação:** a conta do cliente vale assim que é criada. Os novos cadastros no gestor (selo no menu, card no painel, aviso do sino e filtro "Novos (7 dias)") servem só para consulta; a equipe pode bloquear qualquer conta.
- **Carrinho, favoritos e pedido só com login:** visitante consulta o catálogo, mas para guardar itens ou pedir precisa entrar com o CNPJ. Nada de carrinho de visitante no navegador.
- **Aviso ao cliente em duas camadas:** (1) notificação no site, em "Minha conta" (criada pela API a cada mudança do pedido); (2) WhatsApp semiautomático: depois de avançar ou cancelar, a equipe toca em "Avisar no WhatsApp" e o WhatsApp do cliente abre com a mensagem pronta; quem envia é a pessoa da equipe. O pedido guarda se o cliente já foi avisado.
- **Evolução futura:** usar a API oficial do WhatsApp (WhatsApp Business Platform) para enviar os avisos sem precisar abrir o WhatsApp à mão.
- **Na importação, a planilha da empresa manda:** o que está preenchido substitui o que o site tem; célula vazia nunca apaga nada. A subcategoria da planilha vale; sem ela, o mapa do ERP deduz.
- **Pendências não travam a importação:** categorias e fabricantes sem mapa e abreviações não revisadas podem ficar para depois. Os produtos entram assim mesmo, e os que ficarem sem categoria aparecem nos avisos do painel.
- **Nada é gravado antes de confirmar:** a prévia é uma simulação. Só "Importar agora" grava.
- **Desfazer só mexe no catálogo:** volta os dados dos produtos e remove produtos e fotos criados pela importação. O estoque não é alterado.
- **Produto sem foto aparece com a imagem padrão** (`public/img/sem-foto.svg`, neutra nos dois temas) na loja e no gestor, onde ganha também o selo "Sem foto" e o aviso no sino.
- **Cantos arredondados centralizados:** os raios são tokens do tema em `src/index.css` (`rounded-panel` 16px, `rounded-card` 12px, `rounded-box` 10px, `rounded-control` 8px, `rounded-cta` 10px, `rounded-pill` para chips e selos, `rounded-t-section` 1.5rem na página inicial). Ícones e botões redondos continuam `rounded-full`. O raio de dentro nunca passa o de fora.
- **Barra de filtros do gestor** (`src/components/manager/ManagerFilterBar.tsx`): busca, botão Filtros (popover no computador, gaveta no celular, com Aplicar e Limpar), ordenação, menu Exportar, chips de atenção (uma opção por vez) e etiquetas removíveis. Usada em Produtos, Pedidos (faixa de etapas com `GET /pedidos/contagens`, selos de novos e parados, botão Período com atalhos; filtros na URL sem histórico: `status`, `busca`, `periodo` = hoje/7d/30d/mes/personalizado com `de`/`ate`, `novos=1`, `parado=true`) e Clientes (chips Todos, Novos (7 dias), Sem CNPJ validado, Com pedido de senha; filtros na URL: `busca`, `novos=7`, `sem_cnpj=true`, `senha=pendente`, `ordenar`). A API de clientes não filtra por pedido de senha: esse chip mostra a lista de `/redefinicoes-senha/pedidos` no lugar da tabela.
- **Selo de notificação único** (`src/components/manager/Badge.tsx`): número centralizado, largura mínima, "99+" a partir de 100, nunca com 0, com `title` e `aria-label` completos ("3 pedidos novos"). **Vermelho = novidade** desde a última visita (pedidos não abertos, produtos novos para repor, avisos novos); **laranja = pendência** que continua até alguém tratar (pedidos de nova senha, carrinhos sem contato). O selo de **Produtos** guarda no navegador (por usuário) a última contagem vista: some ao entrar em Produtos e volta só com a diferença ("+2"); dentro da tela, o chip "Repor estoque" mostra o total. Os chips de filtro continuam mostrando a contagem, inclusive 0 (são contagens de filtro, não selos de notificação).
- **Retorno das ações rápidas** (`src/hooks/useAcao.ts` e `ToggleSalvando`): a tela muda na hora, mostra "salvando" e um ✓ por 1,5 s, trava enquanto salva, oferece "Desfazer" no aviso e, se o servidor recusar, volta como estava com a mensagem de erro. A linha desativada fica na lista, esmaecida e com "Inativo", até recarregar ou trocar o filtro.
- **Ajuda por tela** (`src/data/ajuda.ts` e o botão "?" do canto): as explicações saíram de baixo dos títulos e foram para um painel com acordeão acessível (setas, Home/End, Esc).
- **Exclusão com a senha** (`src/components/manager/ConfirmarExclusao.tsx`, `src/utils/exclusao.ts`): toda exclusão da equipe usa a mesma janela, "Digite a sua senha para excluir". Isso vale para banner, pop-up, bloco, seção personalizada da Página inicial, campanha, categoria/marca, traduções (categorias, fabricantes, marcas por palavra, abreviações), nota interna, foto de produto e produto.
  - O `DELETE` vai com `{ senha_confirmacao }`. A janela trata 401 ("Senha incorreta"), 403 (sem permissão) e 409 (mostra a mensagem do servidor) sem fechar. O botão mostra "Excluindo…" e depois "✓ Excluído".
  - Quem tem `pode_excluir: false` não vê os botões de excluir.
  - Em **Equipe**, a coluna e a chave **"Pode excluir"** (`PATCH /admin/usuarios/:id { pode_excluir }`) aparecem só para quem gerencia a equipe.
  - Em **Produtos**, "Ativo" continua sendo o "Desativar" (sem senha). **"Excluir definitivamente"** só aparece quando o produto vem com `pode_excluir_definitivo: true`.
- **Cor livre nos painéis de marca** (`src/data/paletaMarcas.ts`):
  - Escolha: as 6 cores de sempre como sugestões, mais "Outra cor", que abre o seletor nativo e um campo #RRGGBB validado na hora.
  - Envio: o nome antigo quando a cor é uma das 6; senão, o código em minúsculas.
  - Contraste: o texto fica claro ou escuro conforme a luminância da cor. Se nenhum dos dois chega a 4,5:1, aparece um aviso, sem bloquear.
  - Visual: no claro, cor chapada; no noturno, um gradiente gerado do próprio código (classe `painel-livre`). A prévia mostra o painel ao vivo.
  - O back aceita `#rrggbb` em `home.marcas[].cor`. Cor inválida volta `400` (os outros campos, `422`): nos dois casos a mensagem do back aparece embaixo das cores do painel certo (`conteudo.itens[N].cor`).
- **Contagens à prova de resposta estranha** (`src/utils/contagens.ts`): `GET /pedidos/contagens` (`{ por_status, total, novos, parados }`) e `GET /clientes/contagens` (`{ total, novos_7_dias, sem_cnpj, com_pedido_senha, inativos }`) são conferidas antes de usar. Números em texto viram número e etapa ausente conta 0. Resposta ausente, com erro ou fora do formato esconde os números (faixa com "—", chips e selos sem número) e mostra "Não deu para carregar os números. Tentar de novo"; a lista continua funcionando.
- **Página inicial editável sem piscar:** a loja guarda no navegador a última versão dos blocos `home.*` e mostra na hora; na primeira visita, as seções esperam a resposta (no máximo 800 ms) antes de aparecer. Sem bloco, valem os textos e fotos do código (`src/data/paginaInicial.ts` e `src/data/brands.ts`).
- **Celular sem mudar o computador:** as melhorias de celular usam as classes base do Tailwind para o celular e `md:` para manter exatamente o layout de computador. Os efeitos de rolagem (parallax e zoom) só rodam no computador e são desligados quando o sistema pede "menos movimento".

## Limitações conhecidas

- O **texto das páginas de marca** (`src/data/brands.ts`) fica no código; os textos e fotos da página inicial (abertura, faixa, benefícios e painéis de marca) agora são editáveis em Conteúdo > Página inicial, com os do código como padrão. As promessas herdadas do site original ("frete grátis em SP", "pedidos a partir de R$ 265,00" e "+ de 2.000 itens") foram trocadas por benefícios que o sistema tem de verdade; ainda assim, os textos novos precisam ser confirmados com a empresa.
- Há **testes automáticos** com Vitest e Testing Library (`npm test`), que rodam sem o back-end, com a API simulada. Eles não substituem o teste manual contra a API de verdade, em celulares reais e em outros navegadores, nem o envio de planilha e de fotos pela tela.
- **Sem envio de e-mails.** Recuperação de senha: na tela de entrar, o cliente informa o CNPJ em "Esqueceu a senha?"; a equipe vê o pedido no gestor e gera um link de uso único com validade, enviado pelo WhatsApp (ou define uma senha temporária). Não há recuperação sozinha por e-mail.
- **Avisos ao cliente pelo WhatsApp não são automáticos:** a equipe precisa tocar em "Avisar no WhatsApp" e enviar a mensagem no próprio WhatsApp. A notificação no site é criada pela API.
- **Filtro de ativo em Clientes depende do back:** o chip "Inativos" pede `GET /clientes?ativo=false` e o cartão "Clientes ativos" abre `?ativo=true`; o front não filtra no navegador. O `listarClientes` do back conferido ainda ignora `ativo`: até ele aceitar o parâmetro, as duas listas mostram todos os clientes.
- **Exclusão com senha: segue o contrato do back** (`docs/API.md`, "Exclusões: permissão `pode_excluir` e senha de confirmação"). Os nomes estão em `src/utils/exclusao.ts`.
  - O front usa: `pode_excluir` no usuário (login e `/auth/me`); `senha_confirmacao` no corpo do `DELETE`; `DELETE /produtos/:id/imagem` e `DELETE /produtos/:id/definitivo`.
  - Erros tratados: `401 SENHA_CONFIRMACAO_INVALIDA` (não desloga), `403 SEM_PERMISSAO_EXCLUIR`, `409 PRODUTO_TEM_PEDIDOS` e `429 MUITAS_TENTATIVAS`.
  - O contrato não diz antes se um produto pode ser excluído de vez. Por isso "Excluir definitivamente" aparece para quem tem a permissão, e o back responde `409` quando o produto tem pedidos. Se o produto vier com `pode_excluir_definitivo: false`, o botão some.
  - Categorias, subcategorias e marcas também usam a janela com senha (o back passa a exigir `pode_excluir` + `senha_confirmacao` nelas).
  - Nenhuma tela manda `imagem_url: null`: a foto do produto só sai por "Remover foto" (`DELETE /produtos/:id/imagem`, com a senha).
- **Marcas por palavra no nome:** a tela usa `GET/POST /mapas/marcas-nome` e `PUT/DELETE /mapas/marcas-nome/:id` (`{ palavra, id_marca, prioridade?, ativo?, aplicar_aos_produtos? }`), que ainda não existem no back conferido; até lá a sub-aba mostra o erro com "Tentar de novo".
- A importação completa (telas da aba "Importar" e "Mapas do ERP") foi feita sobre o contrato combinado com o back-end; as rotas `/importacoes` e `/mapas` ainda precisam ser conferidas contra a API de verdade quando ela estiver pronta. Até lá, cada tela mostra o estado de erro com "Tentar de novo".
- A lista de separação e a impressão do pedido usam a impressão do navegador ("Salvar como PDF"); não há geração de PDF no servidor.
- As **fotos enviadas** pela equipe ficam no servidor da API. A ideia futura é guardá-las na nuvem.

## Documentação relacionada

- **Guia do front-end** e **guia do back-end** (PDF do projeto): passo a passo, regras, testes e glossário em linguagem simples. O que mudou desde a última versão do guia está em [`docs/ATUALIZACOES_GUIA.md`](docs/ATUALIZACOES_GUIA.md).
- No repositório do back: `docs/API.md` (todos os endereços da API) e `docs/MAPA_FRONT_API.md` (cada tela e o endereço da API que ela usa).

## Equipe

- Alice dos Santos Maganhoto 25000188
- Amanda Rodrigues Pristupa Martins 25000009
- Ana Julia Gouveia Mazzi 25000108
- Ana Luiza Soares 25000967
- Hanry de Sousa 24001865
- Mirian Suelen Passos 25000699
