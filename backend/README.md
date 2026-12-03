# Leitura em voz alta do Comunica

O aplicativo usa Piper no dispositivo como padrão, somente em português do Brasil. Faber, Cadu e Jeff leem textos próprios e frases sem enviar o conteúdo para um servidor. O primeiro uso baixa os modelos públicos; apenas esses arquivos são armazenados no Cache Storage. Texto e áudio gerado permanecem na memória da sessão.

## Funcionalidades

- Vozes locais Faber, Cadu e Jeff, de qualidade medium, com revisão pinada.
- Francisca e Antônio para as gravações já incluídas no aplicativo.
- Reprodução de 42 símbolos a partir das gravações incluídas no site.
- Reprodução das 10 frases rápidas padrão em ambas as vozes.
- Montagem local das frases com os símbolos selecionados, respeitando a ordem e as repetições.
- Preparação do áudio durante a composição da frase.
- Redução do silêncio excedente e pausas curtas entre as palavras.
- Ajuste da velocidade com preservação do tom da voz.
- Vozes pt-BR do navegador por escolha explícita. Opções online exigem autorização no seletor e informam o processamento pelo fabricante; falha ou voz ausente retorna para Faber.
- Reutilização dos áudios preparados para reduzir a espera em novas reproduções.
- Controles para interromper a leitura ou reproduzir novamente o áudio pronto.

## Nuvem opcional: desligada no aplicativo

`useSpeech` cria `createEdgeSpeechEngine(null)`. A fábrica sem argumentos também é local. Nenhuma variável de ambiente ativa a nuvem no frontend. Selecionar as gravações Francisca/Antônio não autoriza enviar textos adicionais ao backend.

O backend Python legado com `edge-tts` continua disponível para desenvolvimento separado; ele não está integrado como opção de nuvem da prancha. Não há ativação de nuvem pelo responsável nesta entrega.

## Avaliação do Azure Speech oficial

Para uma futura opção de nuvem, a recomendação técnica é substituir o cliente não oficial `edge-tts` pela API REST oficial do Azure Speech. A documentação oficial confirma as vozes `pt-BR-FranciscaNeural` e `pt-BR-AntonioNeural` e permite controlar velocidade com SSML. Isso exige um recurso Azure, região e credencial mantida exclusivamente no backend; nenhuma chave deve entrar no bundle Vite.

Antes de habilitar essa opção, implementar autorização explícita do responsável por prancha, aviso de LGPD sobre envio e processamento do texto, revogação, autenticação e limitação de requisições no servidor. Falhas de rede devem retornar ao Piper sem enviar texto para outro provedor. A autorização de voz do navegador não deve habilitar o backend de nuvem. A migração Azure não foi ativada nem depende de novas credenciais nesta entrega.

Referências oficiais:
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-synthesis-markup-voice
