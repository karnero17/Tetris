# TETRIS :: VS CPU — Neon Edition

Jogo completo de Tetris com modo **Jogador vs CPU**, construído apenas com
**HTML5 + CSS3 + JavaScript ES6** (módulos nativos), Canvas 2D, resolução fixa
800×600, sem bibliotecas, frameworks ou dependências externas.

## Como executar

Basta abrir o arquivo `index.html` diretamente no navegador (duplo-clique
funciona normalmente). O projeto usa scripts JavaScript clássicos carregados
em ordem de dependência (não usa `import`/`export` de módulos ES6), então não
há bloqueio de CORS nem necessidade de servidor local — é 100% "abra e jogue".

Se preferir mesmo assim rodar por um servidor local (por exemplo, para testar
como ficaria hospedado), qualquer servidor de arquivos estáticos funciona:
```bash
cd tetris-vs-cpu
python3 -m http.server 8000
```
e depois abra `http://localhost:8000` — mas isso é opcional.

## Controles

| Tecla         | Ação                          |
|---------------|-------------------------------|
| ← / →         | Mover peça                    |
| ↑             | Girar (sentido horário)       |
| Z             | Girar (sentido anti-horário)  |
| ↓             | Soft Drop (queda acelerada)   |
| Espaço        | Hard Drop (queda instantânea) |
| C / Shift     | Hold (guardar peça)           |
| P / Esc       | Pausar                        |

## Regras implementadas

- **7-Bag Randomizer**: cada "saco" de 7 peças é embaralhado e todas aparecem
  antes de qualquer repetição.
- **Hold**: guarde a peça atual uma vez por peça (até ela travar).
- **Ghost Piece**: contorno translúcido mostrando onde a peça vai pousar.
- **Soft Drop / Hard Drop**: queda acelerada com pontos, ou queda instantânea.
- **Lock Delay**: 0.5s de tolerância antes de travar, com reinício limitado
  (até 15 vezes) para evitar "spin infinito".
- **Combos**: bônus de pontuação por limpezas consecutivas.
- **Back-to-Back**: bônus de 50% para Tetris/T-Spins consecutivos sem
  interrupção por uma limpeza "fraca".
- **T-Spins**: detectados pela regra clássica dos "3 cantos" (incluindo
  diferenciação entre T-Spin normal e T-Spin Mini).
- **Ataque por peças (estilo Tetris Attack/SNES)**: toda vez que você (ou a
  CPU) limpa uma ou mais linhas, uma quantidade de peças aleatórias é
  "arremessada" para o tabuleiro do adversário. Cada peça cai sozinha,
  sem controle, até travar em algum lugar da pilha — quanto mais linhas você
  limpa de uma vez (e quanto maior o combo/back-to-back), mais peças você
  manda. Um emblema vermelho ao lado do tabuleiro mostra quantas peças estão
  a caminho.
- **Rotação estilo SRS**: tabelas de wall-kick para peças JLSTZ e I.

## A IA da CPU

A CPU decide onde encaixar cada peça avaliando **todas** as combinações de
rotação × coluna (incluindo a opção de usar o Hold), simulando o resultado em
uma cópia do tabuleiro e pontuando cada posição final com uma combinação de
heurísticas:

- Altura agregada da pilha
- Número de buracos criados
- Irregularidade (bumpiness) do perfil da pilha
- Linhas completadas (com pesos diferentes por dificuldade — dificuldades
  mais altas preferem guardar linhas para um Tetris)
- Bônus de "poço" (well) — recompensa manter uma coluna lateral baixa para
  possibilitar limpezas maiores com a peça I

Para parecer mais humana, a CPU:
- Espera um "tempo de reação" antes de agir (varia por dificuldade)
- Move e gira a peça passo a passo (não teleporta), com velocidade variável
- Tem uma chance de "erro" (ruído aleatório na avaliação) que diminui com a
  dificuldade

Quatro níveis: **Fácil, Médio, Difícil e Especialista** — cada um com pesos,
velocidade de reação e taxa de erro diferentes.

## Arquitetura (módulos)

```
index.html            Estrutura da página e telas sobrepostas (menu, pausa, fim de jogo)
css/style.css          Tema visual neon futurista
js/
  piece.js             Formas dos tetraminós, cores, rotação SRS, wall-kicks, 7-bag
  board.js              Grade do tabuleiro, colisões, limpeza de linhas, garbage, heurísticas
  game.js               Motor de uma partida: gravidade, lock delay, pontuação,
                         combos, back-to-back, T-spin, garbage
  cpu.js                Inteligência artificial da CPU (heurísticas + execução gradual)
  renderer.js           Desenho em Canvas 2D (tema vidro/gelo neon)
  effects.js            Sistema de partículas e animações leves
  sound.js               Efeitos sonoros sintetizados via WebAudio (sem arquivos de áudio)
  ui.js                 Telas sobrepostas (menu, pausa, fim de jogo, contagem regressiva)
  main.js                Ponto de entrada: input, loop principal, orquestração geral
```

Essa separação permite expandir o projeto facilmente — por exemplo, adicionar
um modo multiplayer online trocaria apenas a forma como o `Game` do "CPU" é
alimentado (de `CPUController` para mensagens de rede), sem tocar em
`board.js`, `piece.js` ou `renderer.js`.

Cada arquivo é um script clássico (sem `type="module"`) que se registra em um
namespace global compartilhado (`window.TVS`), evitando qualquer restrição de
CORS de módulos ES6 ao abrir o jogo direto do disco. A ordem de carregamento
no `index.html` respeita as dependências entre os módulos.

## Desempenho

O desenho de blocos já fixados no tabuleiro evita efeitos de brilho pesados
(`shadowBlur`) por célula — o brilho intenso é reservado para a peça ativa,
o ghost piece e os efeitos de partículas, mantendo o jogo fluido mesmo em
hardware simples.
