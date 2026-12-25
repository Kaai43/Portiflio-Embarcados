# AGENTS.md — Visualizador 3D (especificação do projeto)

> **Estado atual:** somente este `AGENTS.md` existe. O site, scripts, painel, skills e plugin **ainda não foram criados**. Este arquivo é a fonte da verdade e define tudo o que deve ser feito quando o usuário autorizar a implementação.

## 1. Objetivo

Criar um aplicativo simples em **HTML, CSS e JavaScript** para visualizar um modelo 3D que **o usuário vai definir depois**. A entrada é `index.html`, onde o usuário abre o visualizador e vê o modelo se mexer (rotação/animação, órbita e zoom).

- Enquanto o modelo não é definido, `index.html` mostra um placeholder em CSS 3D (cubos girando) identificado como demonstração, e o pipeline fica em `planejamento`.
- Quando o usuário informar o modelo (preferência: `.glb`; se `.gltf`, junto com `.bin` e texturas; ou um caminho/URL local), o placeholder é substituído pelo visualizador Three.js real, com o modelo em `assets/models/` e bibliotecas em `vendor/three/`.
- Tudo roda localmente, sem backend, sem build obrigatório e sem requisições externas em tempo de execução.
- **Não implementar o site agora.** Só iniciar a implementação quando o usuário pedir explicitamente; até lá, manter somente este documento.

## 2. Equipe, subagentes e modelos (obrigatório)

| Papel | Subagente | Modelo | ID | Responsabilidade |
| --- | --- | --- | --- | --- |
| **Orquestrador principal** | sessão principal (Claude) | **Claude Sonnet 5.5** | `claude-sonnet-5-5` | Planeja, delega, controla o progresso, cobra revisões e faz a validação final. Não implementa blocos grandes de código: delega ao programador. |
| **Programador principal** | `programador` (`.claude/agents/programador.md`) | **Claude Sonnet 5.6** | `claude-sonnet-5-6` | Implementa em HTML, CSS e JavaScript, integra o modelo, corrige achados e executa os testes simples de segurança após as revisões. |
| **Revisores principais** | `revisor-a` e `revisor-b` (`.claude/agents/revisor-*.md`) | **Claude Haiku 5.5** (fallback: **Haiku 4.5**) | `claude-haiku-5-5` (fallback `claude-haiku-4-5`) | Revisão independente e somente leitura: A cuida de requisitos, código e acessibilidade; B cuida de render, desempenho e segurança básica. |

Regras:

- Fixar o modelo do orquestrador em `.claude/settings.json` do projeto: `"model": "claude-sonnet-5-5"`. Não alterar as configurações globais do usuário (`~/.claude/`).
- Se a sessão abrir com outro modelo, trocar com `/model claude-sonnet-5-5` ou reiniciar com `claude --model claude-sonnet-5-5`.
- Criar os subagentes em `.claude/agents/` com frontmatter `name`, `description`, `tools` e `model` igual ao ID da tabela. Acionar pela ferramenta **Agent** com `subagent_type`: `programador`, `revisor-a`, `revisor-b`.
- Revisores são **somente leitura** no aplicativo; a única escrita permitida é atualizar a própria etapa no painel de progresso.
- Se `claude-haiku-5-5` não estiver disponível na conta, usar `claude-haiku-4-5` nos dois revisores e registrar a troca no painel.
- Delegar exploração pesada a subagentes; revisores Haiku são mais baratos que Sonnet para revisão.

## 3. Fluxo obrigatório do pipeline

Etapas (IDs usados pelo painel): `planejamento` → `programacao` → `revisao-a` + `revisao-b` → `correcoes` → `testes-seguranca` → `validacao-final`.

1. **Planejamento** (Orquestrador · Sonnet 5.5): entender o pedido, confirmar com o usuário o modelo 3D e os detalhes de exibição, registrar o plano. Só concluir `planejamento` quando o modelo e o escopo estiverem claros.
2. **Programação** (Programador · Sonnet 5.6): implementar/atualizar o visualizador; validar sintaxe, carregamento e console; concluir `programacao` com resumo.
3. **Revisão A e Revisão B** (Revisores · Haiku 5.5, em paralelo ou em sequência): revisar sem editar o app. Cada revisor marca sua etapa como `reprovado` (com achados) ou `concluido` (aprovado, com resumo). Não avançar com achado crítico/alto em aberto.
4. **Correções** (Programador · Sonnet 5.6): se qualquer revisão reprovar, corrigir apenas os achados, rodar as verificações e concluir `correcoes`; o orquestrador reenvia as duas revisões. Limite: 3 rodadas de correção; depois disso, escalar ao usuário.
5. **Testes simples de segurança** (Programador · Sonnet 5.6): **somente depois que `revisao-a` E `revisao-b` estiverem `concluido`** (o comando de progresso bloqueia o início antes disso). Executar `node scripts/check-security.mjs` e o checklist manual da seção 8; registrar o resultado e concluir a etapa.
6. **Validação final** (Orquestrador · Sonnet 5.5): conferir critérios de aceite, evidências, painel atualizado e entregar um resumo curto ao usuário em português.

Regras:

- Status de etapa: `pendente`, `em_andamento`, `concluido`, `reprovado`, `pulado`.
- Se os testes de segurança exigirem correção de código, o programador corrige, reexecuta `check-security` e registra novamente. Se a correção mudar comportamento visível, reabrir a revisão correspondente antes de concluir.
- Toda mudança de etapa é registrada via CLI de progresso (seção 7). O orquestrador confere o painel ao final de cada etapa.
- Avise o usuário em português, de forma curta, o que está acontecendo e o que ele precisa fornecer (hoje: o modelo 3D).

## 4. Regras de programação (quando autorizado a implementar)

- **Stack:** HTML5, CSS3 e JavaScript puro (ES modules quando houver Three.js). Sem framework, sem bundler, sem backend. `index.html` é a porta de entrada.
- **Organização:** `index.html`, `styles.css`, `progresso.html`, `progresso.css`, `js/*.js`; bibliotecas em `vendor/three/`; modelos em `assets/models/`; scripts de apoio em `scripts/`. Não colocar CSS/JS inline no HTML.
- **Visualizador real:** canvas responsivo; Three.js vendorizado localmente em versão fixa (nunca CDN); `GLTFLoader` com estados de carregamento e erro amigáveis; enquadramento automático do modelo com `Box3`; rotação automática/animação com `requestAnimationFrame` + delta limitado; `OrbitControls` (arrastar para orbitar, roda para zoom); pausa quando a aba/canvas não está visível; `devicePixelRatio` limitado a 2; `prefers-reduced-motion` respeitado (rotação automática inicia pausada); descarte de geometrias, materiais e texturas ao trocar/remover o modelo.
- **Placeholder:** enquanto o modelo não chega, manter um placeholder em CSS 3D funcional (cubo girando), com botões acessíveis de pausar/retomar e link para o painel de progresso, claramente rotulado como demonstração.
- **Import map / CSP:** a CSP não permite `unsafe-inline`. Se usar import map inline, incluir o hash SHA-256 dele em `script-src`; nunca usar `unsafe-inline`/`unsafe-eval`. Alternativa: reescrever os imports dos addons para caminhos relativos. CSP base restritiva (validar em `http://` e `file://`):
  `default-src 'self' file:; script-src 'self' file:; style-src 'self' file:; img-src 'self' file: data: blob:; connect-src 'self'; media-src 'self' file: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'`.
- **Segurança por padrão:** nada de `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write` com dados; nada de `eval`/`new Function`; nada de handlers inline (`onclick` etc.) nem `javascript:`; nada de URLs `http(s)://` em tempo de execução; nada de cookies, `localStorage`, telemetria ou segredos. Usar `textContent`/`createElement` e `addEventListener`; links externos com `rel="noopener noreferrer"`.
- **Acessibilidade:** HTML semântico (`header`, `main`, `nav`, `section`, `footer`), `lang="pt-BR"`, viewport, títulos, botões com nomes acessíveis e `aria-pressed` quando aplicável, foco visível, contraste adequado, regiões dinâmicas com `aria-live`/`role="status"` quando fizer sentido.
- **Simplicidade e idioma:** código curto, legível, sem dependências desnecessárias; comentários só onde não for óbvio; interface, textos e respostas em português do Brasil.
- **Testes após programar:** `node --check` em todos os `.js`/`.mjs`, abrir via servidor local, conferir console limpo, carregamento do modelo e comportamento responsivo.

## 5. Skills obrigatórias (5 de render/economia de tokens)

Criar em `.claude/skills/<nome>/SKILL.md` (frontmatter `name` e `description`, carregamento sob demanda — ler só o que a tarefa precisa):

| Skill | Quando usar | Conteúdo/foco |
| --- | --- | --- |
| `render-3d-fundamentos` | Criar ou refatorar o setup 3D (cena, câmera, luz, renderer, resize, fallback, CSP). | Setup mínimo com Three.js local, `ResizeObserver`, canvas responsivo, fallback sem WebGL, import map/CSP. |
| `render-cena-animacao` | Movimento, rotação automática, `OrbitControls`, loop com delta, pausa e `prefers-reduced-motion`. | Loop com `requestAnimationFrame` e delta limitado, damping, pausa em aba oculta, controles acessíveis, `AnimationMixer`. |
| `render-performance` | Otimizar FPS, DPR, pausas, sombras, descarte de recursos e orçamento de GPU. | DPR ≤ 2, orçamento de 60 fps, renderização sob demanda quando ocioso, sem alocações no loop, `dispose()` de geometrias/materiais/texturas. |
| `render-assets-carregamento` | Integrar o modelo GLB/GLTF, loader, progresso, enquadramento e animações do modelo. | `GLTFLoader` (e decodificadores locais Draco/Meshopt/KTX2 se necessário), `LoadingManager`, estados de carregamento/erro, `Box3`, `AnimationClip`/`AnimationMixer`. |
| `render-token-economy` | Antes de explorar ou editar o projeto; sempre que o custo de tokens importar. | Buscar antes de ler, patches pequenos, não abrir `vendor/`/`tools/`/minificados, prefixo de prompt estável, delegação e TokenEconomizer. |

Skill extra (wrapper da Microsoft): `.claude/skills/microsoft-token-economizer/SKILL.md`, documentando o plugin oficial e os princípios manuais caso ele não carregue (seção 6).

## 6. Skill/plugin da Microsoft — TokenEconomizer

O [microsoft/TokenEconomizer](https://github.com/microsoft/TokenEconomizer) (MIT; Microsoft Research + UC Berkeley) é o plugin oficial de economia de tokens para Claude Code. Quando a implementação for autorizada, instalá-lo em **escopo de projeto**:

```powershell
git clone https://github.com/microsoft/TokenEconomizer tools/TokenEconomizer
claude plugin marketplace add "C:\caminho\do\projeto\tools\TokenEconomizer" --scope project
claude plugin install tokeneconomizer@tokeneconomizer --scope project -y
```

- **Requisitos:** Python 3.10+ no `PATH` e o clone em `tools/TokenEconomizer/` preservado (o Claude Code executa o plugin a partir dele). Não apagar essa pasta depois de instalado.
- **Verificação:** `claude plugin details` e, no terminal, `cmd /c "tools\TokenEconomizer\plugin\scripts\te.cmd --host claude status"`.
- **Comandos no Claude Code:** `/tokeneconomizer:status`, `/tokeneconomizer:toolprune`, `/tokeneconomizer:microskills`, `/tokeneconomizer:config set microskills=on`, `/tokeneconomizer:toolprune refresh-catalog` (uma vez por máquina).
- **Padrões:** `toolprune=auto` e `loopguard=nudge` ligados; `microskills=off` (ativar com `microskills=on` é opcional — o propositor/juiz faz chamadas de modelo pagas na conta do usuário).
- **Compatibilidade:** o plugin foi testado até o Claude Code 2.1.329 e falha de forma aberta; se não carregar em versões mais novas (aqui: 2.1.358), a sessão continua normal e a skill wrapper cobre o básico.
- **Atualização:** `git -C tools/TokenEconomizer pull`.
- **Princípios manuais (fallback):** (1) micro-skills: registrar em `AGENTS.md`/skills apenas fatos recorrentes e comprovados do repositório; (2) poda de ferramentas: não carregar MCP/plugins/ferramentas que a tarefa não usa; (3) guarda de loop: se o mesmo comando/erro falhar 2–3 vezes, parar e mudar de abordagem; (4) medir custo/qualidade antes e depois sem sacrificar revisões nem testes de segurança.

## 7. Visualização do progresso do Claude

O progresso deve ser visível em três camadas, tudo local:

### 7.1 Dados

- `progresso.json` — fonte da verdade, com: `projeto`, `descricao`, `atualizado_em`, `sessao` (`etapa_atual`, `status`, `agente`, `modelo`, `detalhe`), `etapas` (as 7 etapas com `id`, `rotulo`, `curto`, `responsavel`, `modelo`, `descricao`, `status`, `inicio`, `fim`, `resumo`), `rodadas_revisao`, `historico` (lista de `{em, etapa, status, nota}`, limitada a ~80 entradas) e `metricas.testes_seguranca` (`status`, `total`, `aprovados`, `atualizado_em`).
- `progresso.js` — snapshot `window.__PROGRESSO__ = {...};` gerado automaticamente para o painel funcionar via `file://`.
- `progresso-atividade.json` e `progresso-atividade.js` — atividade ao vivo gravada de forma atômica (tmp + rename) e silenciosa pelo hook, separada do `progresso.json` para evitar corrida: `{em, evento, sessao, cwd, agente, estado, rotulo, detalhe}`.
- Escritas atômicas; nunca editar `progresso.js`/`progresso-atividade.js` manualmente.

### 7.2 CLI e hooks

- `scripts/progresso.mjs` (Node, sem dependências) com subcomandos:
  - `show`
  - `etapa <id> <status> [--resumo "texto"] [--nota "texto"] [--forcar]`
  - `nota "texto" [--etapa <id>]`
  - `seguranca --status pendente|em_andamento|aprovado|reprovado --total N --aprovados N [--resumo "texto"]`
  - `reset --confirmar`
  - `snapshot`
- **Gate obrigatório:** bloquear `etapa testes-seguranca em_andamento|concluido` se `revisao-a` ou `revisao-b` não estiverem `concluido` (salvo `--forcar` com justificativa explícita do orquestrador).
- Incrementar `rodadas_revisao` ao iniciar `correcoes` (quando a etapa ainda não estava `em_andamento`). Aceitar aliases de status em português (ex.: `concluído`, `aprovado`).
- `scripts/progresso-hook.mjs` — hook assíncrono, lê o JSON do evento em stdin, nunca bloqueia nem altera o app, sempre sai com código 0, e grava somente `progresso-atividade.*`. Eventos: `SessionStart`, `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure`, `SubagentStart`, `SubagentStop`, `Stop`, `SessionEnd`. Mapear ferramenta/agente/entrada para `{evento, rotulo, detalhe}` com detalhes truncados (~120 caracteres); `Stop`/`SessionEnd` → `estado: "ocioso"`, demais → `"trabalhando"`.
- `.claude/settings.json` do projeto deve conter `model`, `statusLine` (`{ "type": "command", "command": "node .claude/statusline.mjs", "padding": 0, "refreshInterval": 2 }`) e os hooks acima usando **exec form** (`"command": "node"`, `"args": ["${CLAUDE_PROJECT_DIR}/scripts/progresso-hook.mjs"]`, `"async": true`, `"timeout": 5`).
- `.claude/statusline.mjs` — lê o JSON da sessão do Claude Code em stdin + `progresso.json` + `progresso-atividade.json`; imprime duas linhas: (1) `◆ VISUALIZADOR 3D`, barra de progresso das 7 etapas, etapa atual, modelo e última atividade recente; (2) modelo da sessão, contexto usado (barra colorida), custo (`$0.xx`), duração e limite de 5h se presente. Tolerar campos ausentes/nulos e usar saída ANSI; adaptar em largura menor.

### 7.3 Painel e servidor local

- `progresso.html` + `progresso.css` + `js/progresso-painel.js`:
  - Layout responsivo, em português, com: progresso geral (percentual e etapas concluídas), etapa atual, agente/modelo, detalhe; cartões de etapa, responsável, rodadas de revisão e testes de segurança; timeline das 7 etapas com status/resumo/duração; card de atividade ao vivo; regras do fluxo; histórico (mais recente primeiro).
  - Construir todo o DOM com `createElement`/`textContent` (nunca `innerHTML` com dados dinâmicos), inclusive notas do histórico e nomes de arquivo.
  - Em `http(s)`: buscar `progresso.json` e `progresso-atividade.json` via `fetch` a cada ~2 s (sem cache); pausar polling quando a aba estiver oculta. Em `file://`: recarregar `progresso.js` e `progresso-atividade.js` via tag `<script>` dinâmica com fallback. Valores inválidos/ausentes não podem quebrar o painel.
  - CSP restritiva sem `unsafe-inline`; scripts clássicos externos para funcionar em `file://`.
- `scripts/servir.mjs`: servidor estático em Node, sem dependências, escutando somente em `127.0.0.1:8080` (porta configurável), com MIME correto para `.html/.css/.js/.mjs/.json/.glb/.gltf/.bin/.png/.jpg/.webp/.ktx2/.svg/.wasm`, bloqueio de travessia de diretório e de pastas sensíveis (`.claude`, `.git`, `tools`, `scripts`, `node_modules`, arquivos ocultos), e cabeçalhos `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cache-Control: no-store`.
- `package.json` mínimo (sem dependências) com scripts `start` (`node scripts/servir.mjs`), `progresso` (`node scripts/progresso.mjs show`) e `seguranca` (`node scripts/check-security.mjs`).

## 8. Testes simples de segurança (após as duas revisões)

Responsável: **Programador (Sonnet 5.6)**, somente depois que `revisao-a` e `revisao-b` estiverem `concluido`.

Automático: `node scripts/check-security.mjs` (ou `npm run seguranca`) — verifica arquivos obrigatórios, CSP restritiva sem `unsafe-inline`/`unsafe-eval`, ausência de scripts/estilos/handlers inline e URLs `javascript:`, ausência de recursos remotos, ausência de `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write` e de `eval`/`new Function`, ausência de segredos/chaves, `rel="noopener"` em `target="_blank"`, existência dos recursos locais, sintaxe JS via `node --check`, privacidade básica (sem cookies/storage/telemetria) e cabeçalhos/proteções do servidor local. Qualquer `FALHOU` deve ser corrigido antes de concluir.

Checklist manual mínimo:

1. `npm start` e abrir `http://127.0.0.1:8080/` e `/progresso.html`: console sem erros nem violações de CSP.
2. Aba Rede: somente requisições para `127.0.0.1:8080`; nenhum host externo.
3. `Invoke-WebRequest -Method Head http://127.0.0.1:8080/` (ou `curl -I`): conferir `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.
4. Com o modelo real: caminho inválido ou arquivo corrompido mostra erro amigável, sem stack trace nem detalhe interno.
5. Textos dinâmicos (notas do histórico, nomes de arquivo) aparecem como texto literal, nunca como HTML executado.
6. Nenhum segredo, chave ou credencial no repositório; nenhuma chamada externa em tempo de execução.

Registrar o resultado com `node scripts/progresso.mjs seguranca --total <n> --aprovados <n> --status aprovado --resumo "..."` antes de marcar `testes-seguranca` como `concluido`.

## 9. Critérios de aceite (Definition of Done)

- [ ] `index.html` abre via `npm start` e mostra o visualizador 3D com o modelo definido (ou o placeholder identificado, enquanto o modelo não chega), com movimento e interação, responsivo, sem erros no console.
- [ ] Carregamento local: Three.js em `vendor/three/`, modelo em `assets/models/`, nenhuma dependência remota; CSP restritiva sem `unsafe-inline`.
- [ ] `revisao-a` e `revisao-b` aprovadas por Haiku 5.5 (ou fallback Haiku 4.5 registrado).
- [ ] `testes-seguranca` concluído por Sonnet 5.6 com `check-security` sem falhas e checklist manual registrado.
- [ ] Cinco skills de render/economia criadas e wrapper da Microsoft documentado; TokenEconomizer instalado em escopo de projeto ou fallback manual registrado.
- [ ] Painel `progresso.html` e status line refletindo o estado real; `progresso.json` válido e com histórico.
- [ ] Resumo final do orquestrador (Sonnet 5.5) em português, curto, com o que foi feito, como abrir e pendências.

## 10. Economia de tokens

- Seguir `render-token-economy` e manter o TokenEconomizer ativo. Ler só faixas necessárias; nunca abrir `vendor/`, `tools/`, `*.min.js`, `progresso.js` ou `progresso-atividade.*` sem motivo de depuração.
- Preferir `Edit` a `Write`; não reescrever arquivos inteiros; não reformatar o que não mudou.
- Buscar com `Grep`/`Glob` antes de ler; respostas e logs filtrados/curtos; não colar arquivos inteiros no chat.
- Delegar exploração pesada a subagentes e usar Haiku 5.5 para revisão.
- Evitar repetir o mesmo comando que falhou 2–3 vezes; mudar de abordagem (ou deixar o `loopguard` agir).
- Manter o prefixo do prompt estável (não editar `AGENTS.md`/skills no meio de uma tarefa sem necessidade) para preservar o cache.

## 11. Ordem de implementação futura (quando o usuário autorizar)

1. **Planejamento:** confirmar o modelo 3D (arquivo/caminho e preferências de exibição) e registrar o plano; concluir `planejamento` só quando o modelo e o escopo estiverem claros.
2. **Estrutura:** criar os scripts de progresso, o painel, o servidor local, o `package.json`, os 3 subagentes, as 5 skills + wrapper da Microsoft, a instalação do TokenEconomizer e a status line/hooks. Criar `index.html` com o placeholder em CSS 3D (ou o visualizador real, se o modelo já estiver definido).
3. **Programação:** acionar `programador` (Sonnet 5.6) para implementar; validar sintaxe, carregamento e console.
4. **Revisões:** acionar `revisor-a` e `revisor-b` (Haiku 5.5); se reprovar, acionar `programador` para correções e reenviar (máximo 3 rodadas).
5. **Testes de segurança:** somente após as duas aprovações, `programador` executa `check-security` + checklist manual e registra.
6. **Validação final:** orquestrador confere DoD, painel/status line e entrega resumo curto.

## 12. Comandos previstos (após a implementação)

```powershell
npm start                      # servidor local em http://127.0.0.1:8080
npm run progresso              # resumo do pipeline no terminal
npm run seguranca              # testes simples de segurança
node scripts/progresso.mjs show
node scripts/progresso.mjs etapa <id> <status> [--resumo "texto"] [--nota "texto"]
node scripts/progresso.mjs nota "texto" [--etapa <id>]
node scripts/progresso.mjs seguranca --total N --aprovados N --status aprovado --resumo "texto"
node scripts/progresso.mjs reset --confirmar
claude                         # abre o Claude Code neste projeto (orquestrador Sonnet 5.5)
```

- Painel do progresso: `progresso.html` via `npm start` (`http://127.0.0.1:8080/progresso.html`) ou duplo clique (fallback `file://`).
- Próximo passo hoje: o usuário informar o modelo 3D (preferência: `.glb`; se `.gltf`, enviar também `.bin` e texturas, ou informar um caminho local) e autorizar a implementação.
