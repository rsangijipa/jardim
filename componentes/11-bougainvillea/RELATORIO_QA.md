# Relatório de QA — S3D-127 Bougainvillea · Quintal em Flor

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- disposeAll(): adota no AssetManager qualquer recurso fora dele antes de liberar
- Diário: inspeção (1 e 3 estruturas), 3 luzes, comparação com foto, captura
- Pausa do usuário silencia áudio e respeita visibilitychange

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| AssetManager libera recursos | ✅ 0 recursos fora do AssetManager; após DISPOSE: 0 geometrias e 0 texturas na GPU |
| Variação de luz preserva detalhes | ✅ nublado/sol/fim de tarde: 0% estourado, ≤0,01% esmagado, desvio de luminância 67–78 |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
