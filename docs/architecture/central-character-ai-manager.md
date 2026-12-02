# Gerenciador Central de Personagens IA

## Objetivo

Introduzir uma camada central para registrar e administrar o ciclo de vida das inteligências dos personagens do Star Frontier. A primeira dupla será Max e Alexia; novos personagens poderão ser conectados sem duplicar a infraestrutura de gerenciamento.

## Limite de responsabilidade

O gerenciador central administra identidades de IA, registro de provedores, inicialização, estado online/offline, mensagens e encerramento. Ele não é uma IA superior e não toma decisões no lugar dos personagens.

O gerenciador de IA também não substitui o roster de personagens existente (`characterManager`), nem cria atores Three.js, física, animação, câmera, controles ou sessões de gameplay. Essas responsabilidades continuam separadas.

## Isolamento obrigatório

- Max usa a identidade de IA `max-character-core`.
- Alexia mantém sua identidade de IA atual e sua integração única com o Ship Computer.
- Cada provedor mantém sua própria memória, histórico, personalidade e permissões.
- Nenhuma memória ou contexto privado é compartilhado automaticamente.
- A falha de inicialização de um agente não bloqueia os demais.
- Encerrar ou trocar o personagem controlado não encerra a outra IA.

## Primeira entrega

`src/character/characterAIManager.js` fornece um registro independente de provedores com:

- registro e validação de IDs estáveis;
- inicialização individual ou em lote, com falhas isoladas;
- estados `registered`, `initializing`, `online`, `shutting-down`, `offline` e `failed`;
- encaminhamento de mensagens somente para agentes online;
- encerramento e remoção controlados;
- snapshots de estado sem assumir a implementação interna de cada IA.

## Integração posterior

A integração com o Runtime deve acontecer somente após a auditoria do fluxo de inicialização de Max/Alexia. O adaptador da Alexia deve conectar o provedor já existente do Ship Computer, sem criar uma segunda IA. O provedor de Max será implementado separadamente e poderá evoluir para raciocínio, memória e autonomia próprios.

A primeira entrega não altera `main.js`, `gameWorld.js`, o Ship Computer nem o fluxo de login. Isso evita misturar a nova camada de IA com a investigação da falha atual de inicialização.
