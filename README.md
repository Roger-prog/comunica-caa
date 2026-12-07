# Comunica — CAA

Comunica é um sistema web de Comunicação Aumentativa e Alternativa (CAA). A aplicação permite expressar necessidades, sentimentos e escolhas por meio de símbolos, composição de frases e leitura em voz alta.

## Desenvolvimento

O frontend usa React 19, TypeScript, Vite e Tailwind CSS 4. O Supabase fornece autenticação, banco e armazenamento. As funções em `api/` atendem fotos e pictogramas.

Use Node 24.15 ou superior da série 24 e npm ci. Consulte o [guia de homologação](HOMOLOGACAO.md) antes de configurar o ambiente.
 
### Executar o Digo no Windows

Esta versão usa exclusivamente contas reais do Supabase. Não há perfil de demonstração ou autenticação fictícia.

Copie `.env.example` para `.env.local` e informe as variáveis do seu projeto Supabase. Mantenha as chaves privadas exclusivamente neste arquivo local ou nas variáveis do servidor de publicação. Não envie o arquivo `.env.local` ao Git ou dentro do ZIP.

Extraia a pasta completa e dê dois cliques em **ABRIR-DIGO.cmd** (Node.js série 24 instalado). Ou, na pasta que contém `package.json`, execute:

```powershell
npm.cmd ci
npm.cmd run dev
```

Abra o endereço **Local** mostrado no terminal. Se a porta 5173 estiver ocupada, o Vite seleciona outra. Entre com sua conta ou faça o cadastro.

A prancha padrão contém **49 cartões organizados em 7 colunas × 7 linhas**, reunindo os 32 pictogramas originalmente fornecidos e 17 novos cartões. Em telas menores a grade se adapta a 5, 3 ou 2 colunas, preservando a ordem e os alvos de toque. Os atalhos + Perguntas, + Pessoas, + Ações, + Descrição e + Tempo abrem categorias sem entrar na frase. Os sete novos pictogramas dos controles foram importados do RAR. **Ops** retira apenas o último símbolo; Limpar frase continua em Mais opções. As configurações individuais permanecem salvas; para adotar a nova grade em uma instalação antiga, use Ajustes → Personalizar prancha → Preferências → Favoritos e Início → Restaurar Início padrão, confirme e salve.

O vocabulário padrão tem arte local, incluindo as ilustrações originais da marca, novas ilustrações dos mascotes e pictogramas vetoriais Digo. As composições que incluem ARASAAC mantêm a atribuição a Sergio Palao/Governo de Aragão e a licença CC BY-NC-SA 4.0. A revisão de adequação dos pictogramas propostos continua disponível no gerenciador da prancha.

As categorias usam imagens locais do Digo acima do texto, em cartões responsivos, com as escolhas de imagem específicas dos pacientes preservadas.

Para publicar na Vercel, mantenha as variáveis do projeto existente e execute `npm run build:publish` (valida as variáveis de publicação antes de compilar). Veja [PUBLICAR_SITE.md](PUBLICAR_SITE.md) para o roteiro de publicação e a lista de verificações.


## Prancha de comunicação

- Prancha visual com figuras ampliadas e respostas Sim/Não. As áreas Início, Essencial, Necessidades, Saúde, Favoritos, Meus símbolos e Frases rápidas ficam reunidas em “Categorias”.
- Controles principais com desenhos grandes e coloridos: rostinho surpreso em “Ops”, folha com seta em “Próxima página” e pasta com cartões em “Categorias”. Os desenhos estão incluídos na aplicação, e o texto serve de apoio. “Ops” desfaz somente a última escolha, e trocar de área preserva a frase montada.
- Estilos da prancha isolados para preservar as fontes, a paleta e o modo escuro das demais telas. O alto contraste mantém os estados de seleção distinguíveis.
- Catálogo ampliado reunindo o vocabulário de CAA, os símbolos originais e os grupos de apoio à teleconsulta.
- Tela inicial configurável, categorias ilustradas e comandos para voltar, desfazer a última escolha e oferecer uma dica.
- Prévia paginada da tela inicial em Ajustes, com a ordem e o tamanho de página em edição. As categorias têm paginação e ordem próprias. As favoritas podem aparecer primeiro, na ordem escolhida pelo responsável.
- Busca que reconhece acentos, variantes de escrita e palavras relacionadas.
- Pictogramas oficiais do ARASAAC com indicação de origem e cartões com legenda quando a imagem aguarda revisão.
- Composição de frases com limite configurável de 8 a 80 símbolos por paciente. A prancha mantém a ordem e as repetições escolhidas.
- Frases rápidas opcionais e personalizáveis, com leitura direta ou adição ao compositor.
- Leitura de cada símbolo e da frase completa.
- Controles para remover um símbolo, desfazer a última adição, limpar a frase e interromper a reprodução.
- Resposta visual ao toque e identificação do último símbolo selecionado.

## Voz e reprodução

- Síntese neural no dispositivo com Faber e Edresson em português do Brasil, para símbolos do catálogo, símbolos personalizados e frases.
- Gravações incluídas de Francisca e Antônio para parte do vocabulário e para as frases rápidas padrão.
- Vozes naturais online (Francisca, Thalita e Antônio) com Azure Speech; Francisca é a voz padrão e pode ser trocada em cada perfil, com retorno automático à voz do dispositivo. Requer `AZURE_SPEECH_KEY` e `AZURE_SPEECH_REGION` no servidor.
- Preferências de voz e velocidade por perfil.
- Reaproveitamento dos áudios gerados durante a sessão.
- Voz do dispositivo disponível por escolha do usuário.

## Perfis e acompanhamento

- Cadastro como responsável ou profissional com indicação da área de atuação.
- Acesso por e-mail e senha ou conta Google.
- Confirmação de e-mail e recuperação de senha por link.
- Conclusão do perfil no primeiro acesso pelo Google.
- Painéis e navegação de acordo com o tipo de conta.
- Perfis individuais de crianças com acesso de corresponsáveis por convite, com permissões de edição e de gestão definidas separadamente.
- Histórico por perfil, com pictogramas, pesquisa, filtro de período e filtros para seleções de símbolos e mensagens reproduzidas. A opção **Sessões de uso** agrupa os novos eventos por perfil enquanto a aplicação está aberta. A próxima interação após 30 minutos de inatividade inicia outra sessão. Os registros anteriores continuam disponíveis como eventos individuais.
- Registro de símbolos do catálogo e símbolos personalizados. Mensagens completas são registradas quando a leitura começa.
- Controles para pausar novos registros e excluir o histórico inteiro ou registros anteriores ao período escolhido.
- Indicadores de uso em períodos de 7 ou 30 dias ou em um período personalizado. Incluem os eventos dos responsáveis autorizados no período escolhido.
- Gráfico diário de seleções e mensagens reproduzidas, com frequência por símbolo e categorias.

## Modo comunicação

- Prancha com a frase, os pictogramas e o cadeado de saída.
- Navegação e menus do responsável ocultos durante o uso.
- Senha própria na entrada e saída, com recuperação por e-mail.
- Ativação de tela cheia em navegadores compatíveis.

## Acompanhamento profissional

- Convites individuais com código de seis dígitos, uso único e validade de 10 minutos.
- Preparação de e-mail com o convite para revisão e envio pelo responsável.
- Painel do profissional com os pacientes vinculados após aprovação do responsável e acesso de consulta ao histórico.
- Seleção de período, paginação dos registros e exportação de relatórios em PDF.
- Relatórios com identificação do paciente, indicadores de uso, tabela de comunicações e paginação.
- Consulta e remoção dos vínculos pelo responsável.
- Permissão separada para o profissional editar a prancha e visualizar suas fotos.
- Observações manuais com data e autor. O profissional vinculado pode registrar uma observação geral ou associá-la a uma gravação quando tiver autorização para revisá-la.

## Acessibilidade e personalização

- Interface responsiva para computador, tablet e celular.
- Cartões ampliados, rótulos textuais e navegação por teclado.
- Varredura opcional por paciente. Inicie na prancha, use Enter ou Espaço para acionar o item destacado e Escape para pausar. O destaque pode durar de 0,5 a 5 segundos. Acionadores compatíveis podem enviar as mesmas teclas.
- Preferências de voz, velocidade, contraste, tamanho, espaçamento, colunas e paginação por paciente.
- Organização de categorias, favoritos, tela inicial e ordem dos símbolos.
- Ajustes com seções de prancha, vínculos, histórico e privacidade e conta. O perfil exclusivamente profissional mantém os ajustes da própria conta.
- Criação, edição e ocultação de símbolos com legenda e fala próprias, pictogramas pesquisáveis e fotos privadas.
- Prévia, recorte e compressão das fotos antes de salvar.

## Relatórios e comunicação

Em **Profissional**, selecione um paciente vinculado e informe as datas no formato **DD/MM/AAAA**. As duas datas estão incluídas, no fuso de São Paulo. A **Visão resumida** mostra os indicadores e o gráfico diário. Em **Registros detalhados**, a busca, o tipo de evento e os controles de página filtram a tabela.

**Exportar PDF** usa todo o período analisado. O **Relatório resumido** reúne identificação, indicadores, gráficos e observações autorizadas. O **Relatório detalhado** acrescenta a tabela individual de eventos. A exportação detalhada aceita até 10.000 eventos e ambos os modelos aceitam até 500 observações no período. Para volumes maiores, divida o período em intervalos menores. Registros antigos sem tipo confirmado contam como dias com registros, sem entrar nos totais de seleções ou de reproduções.

Na Evolução, o paciente pode gravar, ouvir e salvar um trecho com autorização. O titular escolhe a retenção e quais profissionais vinculados podem ouvir e anotar as gravações. O profissional pode criar e editar suas observações na área de acompanhamento, com possibilidade de vincular uma gravação quando tiver a permissão correspondente.

Na prancha ou no painel do paciente, selecione **Ativar modo de teste** para experimentar símbolos e voz. O aviso mostra quando o ensaio está ativo. As interações desse modo ficam fora do histórico e dos indicadores. Use **Desativar modo de teste** antes de retomar o acompanhamento normal. No painel profissional, o teste depende da autorização de acesso à prancha.

**Meu perfil e conta** concentra categoria, registro, estado de validação, alternância de perfil e exclusão. A declaração de categoria não comprova validação. O vínculo com cada paciente continua dependendo da autorização do responsável.

O VLibras é opcional e roda em uma área isolada que contém apenas o guia público da prancha. A tradução depende do serviço externo. Atendimentos que exigem interpretação clínica devem contar com intérprete profissional.

## Roteiro de validação com usuários

Use um perfil fictício de homologação. Prepare um símbolo com uma imagem fictícia e uma frase falada de teste para o cenário familiar. Combine com a pessoa o dispositivo e o tipo de acesso que costuma usar. Leia o objetivo da tarefa sem indicar onde os cartões estão. Se a pessoa pedir ajuda, registre em que ponto ofereceu apoio.

| Cenário | Tarefa | Resultado a observar |
| --- | --- | --- |
| Necessidade básica | Comunique “Quero beber água.” | Localiza os símbolos, monta a mensagem e consegue reproduzi-la. |
| Saúde | Comunique “Estou com dor na barriga.” | Encontra a área de saúde, volta à tela anterior e mantém a frase. |
| Compreensão | Comunique “Não entendi.” | Localiza a mensagem e confirma que a voz esperada foi usada. |
| Comunicação familiar | Use a foto de teste para pedir para falar com um familiar. | Encontra a foto personalizada e completa a mensagem. |
| Correção | Acrescente um símbolo errado e use **Ops**. | Retira o último símbolo e mantém o restante da frase. |

Preencha uma linha por tentativa. Use um código de teste sem identificação pessoal.

| Código | Cenário | Dispositivo e forma de acesso | Toques ou acionamentos | Tempo | Retornos e erros de navegação | Ajuda necessária | Clareza do pictograma e da voz |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

Repita tarefas com teclado e leitor de tela, em celular e tablet e com um acionador configurado como teclado. Confira o foco ao avançar, voltar, trocar de categoria, abrir o compositor e sair do Modo Comunicação. Em homologação, use o Chrome com credenciais fictícias salvas para conferir as sugestões do campo de senha do modo. Registre somente observações do teste e obtenha a autorização adequada antes de coletar voz, imagens ou dados pessoais.

O controle por olhar pode ser avaliado no futuro com um dispositivo que acione o cursor do sistema operacional. Comece pelos alvos maiores da prancha e valide navegação, seleção, correção e saída com o equipamento utilizado pela pessoa. [Controle por olhar no Windows](https://support.microsoft.com/en-us/accessibility/windows/eye-control/eye-control-basics-in-windows)

## Migrações e operação

Em um banco atualizado até a migração 017, aplique as migrações 018 a 020 em ordem antes de publicar o novo frontend. Valide primeiro em homologação com dados fictícios. Para instalações anteriores, aplique também as migrações pendentes respeitando a numeração.

- **010 e 011** habilitam papéis de conta, aprovação de vínculos profissionais e corresponsáveis. O convite de corresponsável vale uma hora, serve para um único uso e exige a conta com o e-mail confirmado indicado pelo responsável. Os pedidos de habilitação profissional ficam em `comunica_react_private.professional_requests`. Consulte os pedidos em aberto com `rejected_at is null` após a migração 019. Depois de conferir os documentos pelos procedimentos do serviço, um operador com acesso SQL privilegiado usa `public.review_caa_professional_role(uuid, boolean)` para aprovar ou recusar o pedido.
- **012 e 013** adicionam áudio privado e consultas de histórico. A retenção padrão do áudio é de 90 dias. Reduzir o prazo também antecipa a expiração das gravações existentes. A migração 012 configura a rotina de limpeza quando `pg_cron` está disponível. Confira o agendamento no banco de homologação. A expiração bloqueia o acesso ao áudio mesmo entre execuções da limpeza.
- **014** exige login recente e confirmação explícita para exclusão de conta. Se houver outro responsável habilitado a assumir um paciente compartilhado, a tela informa quem receberá a responsabilidade antes da exclusão. Casos sem sucessor ou com objetos do Storage em nome da conta entram na fila restrita `comunica_react_private.account_deletion_reviews`. A equipe de privacidade deve revisar a destinação dos dados e dos arquivos, conforme as autorizações e a política de retenção do serviço. Use a API de Storage para transferir ou excluir arquivos. Configure `VITE_CONTACT_NAME` e `VITE_CONTACT_EMAIL` com o canal responsável pelo atendimento.
- **015** acrescenta a identificação opcional de sessão aos eventos e agrega no banco os indicadores de uso por paciente sob as permissões RLS existentes.
- **016** amplia a tabela privada de notas com observações por paciente e preserva as notas das gravações existentes. As permissões de gravação continuam valendo para observações vinculadas a elas.
- **017** reforça as verificações de permissão em uploads de fotos e exclusões de gravações quando ocorrem ao mesmo tempo que a revogação de um vínculo.
- **018** filtra observações por período, permite associar gravações autorizadas e confere os acessos e as versões das notas antes do download.
- **019** registra recusas de validação profissional e permite reenviar uma solicitação. O serviço ainda não estabelece prazo de expiração para a validação.
- **020** conta dias com registros anteriores sem alterar a classificação original e habilita o filtro de eventos sem tipo confirmado.

Em homologação, use pacientes e contas fictícias de titular, corresponsável e profissional. Confira os acessos pelo site e pelas APIs autenticadas antes e depois de revogar os vínculos. Valide o armazenamento de fotos e áudio no Supabase de teste e repita a exclusão de conta com um paciente compartilhado. Confirme que o sucessor mantém o perfil, os símbolos e o histórico e que os casos sem sucessor seguem para revisão.

Em homologação, abra os relatórios profissionais. Informe **02/11/2026** e confira se a data aparece como 2 de novembro no PDF. Exporte os dois modelos. Depois, em homologação, use um paciente fictício com eventos em vários dias. Abra a tabela detalhada, filtre uma mensagem e use a próxima página. Crie uma observação com gravação autorizada, exporte, revogue a permissão sobre áudio e confirme que a observação vinculada sai da próxima exportação. Ative o modo de teste, monte e ouça uma frase e confira que o histórico fica igual. Desative o modo e confirme que a próxima seleção pode ser registrada normalmente. Verifique também os estados de categoria e validação em **Meu perfil e conta**.

## Acesso, prancha e privacidade

Consulte os créditos dos pictogramas e os termos CC BY-NC-SA antes de qualquer uso comercial.

A área **Acessibilidade** permite ampliar o texto, elevar o contraste e abrir Libras. Esses ajustes de entrada e a redução de estímulos visuais da prancha duram enquanto o componente estiver aberto. Os ajustes salvos por perfil continuam independentes. A busca reconhece também “quero”, “preciso” e “acabou”. Os cartões mantêm sua fala e posição. **Desfazer** restaura a última edição destrutiva até a próxima edição, sem registrar novas seleções. Em telas baixas a barra acompanha a rolagem para deixar espaço para os cartões.

### Guia em Libras

O [widget oficial 7](https://www.vlibras.gov.br/doc/widget/installation/webpageintegration.html) cria o próprio botão. O primeiro script não garante que o segundo módulo ou o avatar estejam disponíveis. O guia abre o botão uma vez e espera o evento do player oficial, a presença de controles e o quadro visível. A aplicação aceita apenas mensagens do quadro ativo com origem opaca. Os limites de espera são 20 segundos para o botão e mais 120 para o avatar. Reiniciar cria outro quadro.

O guia é um documento público estático, isolado com `sandbox="allow-scripts"` e sem referência de navegação. O aplicativo não envia frases compostas, tokens, fotos ou prontuários. O serviço externo recebe a conexão e processa os textos selecionados. Evite inserir informações pessoais nas ferramentas do próprio widget. A tradução automática pode falhar e não substitui um intérprete profissional.

O evento Unity e os seletores do Shadow DOM dependem da versão do fornecedor. Revalide após atualizações. Falhas HTTP da tradução só podem gerar o aviso específico quando o navegador expõe o status do recurso. A presença do avatar não garante a tradução de todos os termos. Se alterar o script inline, recalcule o SHA-256 do conteúdo entre as tags, com finais de linha LF, em Vercel e Netlify. O teste LibrasPolicy verifica essa correspondência.

Para homologar, abra o guia pelo login, pela página Sobre e pela prancha. Selecione uma frase pública, confira o movimento, feche e reabra. Bloqueie o script oficial para testar a recuperação. Confira no ambiente publicado os cabeçalhos efetivamente servidos, inclusive a combinação de regras da hospedagem. Use somente perfis fictícios.

### Desempenho e uso sem rede

A aplicação já separa o espaço autenticado, relatórios e processamento de voz em módulos. A imagem do cartão agora pode ser reutilizada pelo React quando suas propriedades permanecem iguais. O pacote do espaço de trabalho ainda merece análise em dispositivos modestos.

A retomada depende de uma primeira abertura online e da conservação do armazenamento pelo navegador. Veja HOMOLOGACAO.md.

### Laboratório local do Comunica CAA 2

Execute `npm ci` e `npm run lab` com Node 24. O comando gera um build separado em `node_modules/.cache/comunica-lab/dist`, inicia o banco PostgreSQL local com as migrações do projeto e mostra o endereço `http://127.0.0.1:4186/laboratorio`. Use as contas fictícias exibidas nessa página para testar a prancha e o Modo Comunicação. Os códigos de recuperação aparecem na caixa de entrada local; nenhum e-mail é enviado e nenhuma conta é criada no Supabase real.

O banco de testes persiste em `node_modules/.cache/comunica-lab/db` até esse diretório ser removido. Use somente informações fictícias. Encerre o servidor com Ctrl+C. O build normal em `dist`, os arquivos `.env` e as contas do site permanecem independentes. O laboratório escuta apenas neste computador e não pode ser publicado na Vercel ou Netlify.

Esse ambiente exercita autenticação local de teste, SQL, RLS, senha do modo, recuperação e revogação de dispositivos. Google, cadastro, recuperação da senha de login, uploads privados e entrega real de e-mail precisam ser validados em homologação conectada aos serviços correspondentes. Apenas a busca de imagens públicas já previstas no aplicativo pode acessar o ARASAAC. `npm run check` inclui os testes integrados do laboratório; os pictogramas dos mascotes continuam disponíveis no build local e no site.
