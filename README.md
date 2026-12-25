# Portfólio Embarcados

Portfólio pessoal de projetos de sistemas embarcados. Site estático em HTML, CSS e JavaScript, sem backend e sem build.

## Projetos

### Óculos assistivos para pessoas cegas

Conceito de óculos escuros inteligentes que avisam o usuário sobre o ambiente sem depender da visão:

- **Vibração por proximidade:** sensores de distância e motores de vibração nas hastes, mais forte quanto mais perto de um obstáculo.
- **Áudio:** alto-falante nas hastes para alertas e avisos.
- **Hardware previsto:** ESP32-S3, sensores ToF, motores LRA, microfone, câmera e bateria.

O site mostra um modelo 3D do óculos (Three.js), com **vista em camadas** dos componentes internos e um **simulador** de aproximação da parede.

> O modelo 3D é procedural e usa a forma de um óculos de referência. Ele pode ser substituído por um arquivo `.glb`.

## Como rodar

Requer [Node.js](https://nodejs.org). O 3D usa módulos ES e não carrega abrindo o arquivo com duplo clique.

```bash
npm start
```

Abra `http://127.0.0.1:8080/`.

## Estrutura

```
index.html        página principal
styles.css        estilos
js/               visualizador 3D e simulador
vendor/three/     Three.js local (sem CDN)
progresso.html    painel de progresso do desenvolvimento
scripts/          servidor local e utilitários
```

## Licença

Three.js: MIT. O restante é de uso pessoal, a definir.
