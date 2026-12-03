# Jardim Botânico 3D

No Windows, abra **Abrir Jardim.bat**, que inicia o servidor de prévia e abre o navegador. Para atualizar a versão de produção, rode `npm run build` antes. Durante a edição, use `npm run dev`. Os HTMLs integrados usam o servidor local para carregar módulos e trocar mensagens com o jardim. Se a página for aberta com dois cliques, ela exibe as instruções de abertura.

- **Desktop:** WASD ou setas para caminhar, arraste para olhar, F para capturar o mouse e E para abrir um estudo próximo. Clique também funciona no elemento, no cartão ou no rótulo.
- **Celular:** mova o joystick e arraste a cena para olhar. Toque no elemento ou no botão de aproximação para abrir.
- **Estudos:** use Anterior ou Próximo para continuar pela rota de vizinhança. Voltar ou Esc devolve a câmera ao ponto de partida no jardim.
- **Teclado:** os atalhos do jardim respeitam campos de edição e combinações do navegador com Ctrl, Alt ou Meta. Ao trocar de aba ou focar um campo, os comandos de movimento são liberados.

## Catálogo

As páginas avulsas `componentes/01-ixora.html`, `componentes/A Engrenagem Natural da Pinha.html` e `componentes/Orquídea — Exploração Botânica Macro.html` são variantes das entradas já catalogadas. Os arquivos têm tamanhos diferentes das versões em pasta, por isso foram preservados como alternativas fora da rota de 21 estudos.

## Verificação

Com Chrome e Python Playwright instalados, rode `npm run build` e `python tools/verify-garden.py`. Use `--studies-only` para medir somente os 21 primeiros quadros e `--navigation-only` para exercitar o acesso, a caminhada, a pré-carga, a troca de estudos e o joystick. `--captures` requer Pillow e atualiza os quadros de 1024 px e os WebPs compactos em `public/estudos`. Rode o build novamente para publicar as novas imagens.

`jardim-qa.json` registra o tempo até o primeiro quadro de cada estudo em Chrome local com SwiftShader, sem pré-carga. Pinha e Cogumelo foram exercitados no modo de compatibilidade WebGL. O resultado depende da GPU, da resolução e da cena. Use `python tools/verify-garden.py --navigation-only --native-gpu --sample-fps` para registrar a amostra no computador que será usado. A medição de 60 fps em GPU média fica fora desse teste por software.
