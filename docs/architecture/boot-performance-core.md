# Star Frontier — Boot & Performance Core

## Objetivo

Criar um núcleo independente para inicialização Android, diagnóstico do dispositivo e adaptação de desempenho. A primeira tela do aplicativo será a interface de inicialização em tela cheia; ela exibirá somente dados realmente obtidos e o progresso real das etapas.

## Estado atual identificado

- O projeto usa Capacitor 7, Three.js 0.180 e Vite 6.
- O Runtime principal já possui `RuntimeKernel`, `RuntimeBridge`, `RuntimeVisibility` e registro modular de sistemas.
- O fluxo atual em `src/main.js` tem `bootApplication()` e `loadingStep()`, mas o progresso inicial é simulado por percentuais e pequenos atrasos.
- A inicialização completa do Runtime e dos sistemas de gameplay ainda acontece no fluxo `startGame()`.
- Já existem gerenciamento de memória no Runtime e perfis de qualidade gráfica. O novo núcleo deve coordená-los, não criar cópias concorrentes.
- A branch antiga `feature/startup-loading-login-flow` contém um fluxo de entrada anterior e não deve ser usada como base do novo núcleo.

## Arquitetura

### Boot Manager

Responsável por:
- controlar o ciclo de inicialização e as etapas com progresso ponderado;
- publicar estado, etapa atual, progresso e erros para a tela;
- distinguir etapas obrigatórias de opcionais;
- impedir que uma etapa seja marcada como concluída antes de seu trabalho real terminar;
- permitir recuperação controlada quando uma etapa opcional falhar.

A interface não inventa percentuais nem usa temporizadores para simular carregamento. O progresso é derivado de marcos reais reportados pelos módulos.

### Device Manager

Responsável por coletar um retrato do dispositivo:
- núcleos lógicos reportados pelo navegador;
- estimativa de memória quando a WebView disponibilizar essa informação;
- dimensões, densidade e orientação da tela;
- informações de GPU expostas pelo contexto WebGL já criado pelo jogo;
- bateria, quando a API estiver disponível;
- informações nativas adicionais somente por uma ponte Android/Capacitor implementada e validada.

Cada campo deve informar valor, origem e disponibilidade. Não apresentar estimativas como medições exatas. A WebView não oferece acesso universal ao modelo exato da CPU/GPU, memória livre do sistema, taxa de atualização física ou temperatura da bateria.

### Performance Manager

Responsável por recomendar e coordenar o perfil de execução:
- qualidade gráfica e escala de renderização;
- distância de renderização, sombras e efeitos;
- orçamento de memória/cache e liberação de recursos;
- limites de carga em situações térmicas ou de bateria desfavoráveis.

Deve integrar os perfis existentes em `src/ui/graphicsQuality.js` e o gerenciador de memória já registrado no Runtime. Não alterar warp, física, geometria ou sistemas aprovados. Alterações automáticas precisam respeitar as preferências explícitas do jogador.

### Runtime Manager

Coordena a preparação e inicialização do Runtime já existente. Não substitui `RuntimeKernel` nem `RuntimeBridge`; usa seus contratos e aguarda confirmação de inicialização dos sistemas obrigatórios.

## Fluxo de inicialização

1. Exibir imediatamente a tela de boot em tela cheia.
2. Aplicar o modo imersivo Android quando a camada nativa estiver disponível.
3. Coletar capacidades do dispositivo sem bloquear a interface.
4. Selecionar um perfil inicial conservador e compatível.
5. Preparar módulos WASM e recursos compartilhados.
6. Inicializar o Runtime e registrar os sistemas essenciais.
7. Carregar recursos de gameplay conforme prioridade e disponibilidade de memória.
8. Confirmar prontidão e então liberar a tela de entrada/menu.

O carregamento da missão após o jogador escolher jogar pode continuar usando a mesma interface, mas com uma sessão de boot separada e etapas específicas da missão.

## Tela inicial

- Ocupa toda a área útil da tela, com suporte a recortes e diferentes proporções.
- Mantém a identidade visual espacial já definida para Star Frontier.
- Apresenta CPU, GPU, RAM, bateria, estado térmico, resolução e taxa de atualização apenas quando os dados forem acessíveis.
- Diferencia dados medidos, estimados e indisponíveis.
- Exibe o nome da etapa real e progresso real.
- Usa animações leves para não competir com o carregamento.
- Não deve exigir toque para iniciar a preparação do aplicativo.

## Integração Android

O projeto usa Capacitor 7 e Three.js na WebView. Dados como temperatura, memória livre do sistema, modelo exato do processador/GPU e taxa física de atualização exigem APIs nativas ou não são expostos em todos os aparelhos. A ponte nativa deve ser pequena, versionada, tolerante à ausência e nunca bloquear o boot.

## Restrições de implementação

- Preservar Three.js Runtime + C++/WASM.
- Não migrar para Unreal Engine.
- Não duplicar o Runtime nem o gerenciador de memória existente.
- Não alterar sistemas de nave, Terra, gravidade, propulsão ou warp nesta frente.
- Tratar falha de diagnóstico como não fatal; tratar falha de Runtime obrigatório como erro de inicialização recuperável.
- Validar build web, testes, APK e comportamento no Galaxy A34 antes de considerar a frente pronta.
