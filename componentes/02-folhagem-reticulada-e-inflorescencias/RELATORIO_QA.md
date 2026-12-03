# Relatório de QA — S3D-118 Folhagem Reticulada & Inflorescências

**Data:** 2026-11-28 · **Branch:** `feat/s3d-117-folha-contraluz-piloto` · **Ambiente:** Windows 11, painel de navegador do Claude Desktop, launcher local.
**Camada comum:** `../_kit/s3d-kit.js` (tutorial pulável, Diário de campo, foto PNG local, qualidade, pausa usuário × host × aba, erro com "Tentar novamente", hook `window.__S3D__`).

## O que mudou
- Inspeção por toque (folha bulada, botão, flor aberta, pedúnculo) com legendas
- LOD por cacho: estames somem a >5,2 u e botões a >9 u (escala por qualidade)
- Diário: 6 descobertas (inclui os 3 climas)
- Pausa/retomada do host passou a ser arbitrada pelo kit; reset virou função reutilizável

## Resultados
| Teste | Resultado |
|---|---|
| Smoke `check-all-games.mjs` | ✅ 1/1 |
| Console na URL direta | ✅ 0 erros |
| Sobreposição kit × UI da cena 1366×768 e 390×844 | ✅ nenhuma (`_kit/qa-overlap.js`), sem scroll horizontal |
| Inflorescência acompanha ramo | ✅ posição da flor no referencial do ramo idêntica antes/depois do vento (flores são InstancedMesh filhas do grupo do ramo) |
| Detalhes reduzem via LOD | ✅ 8→0 cachos com estames/botões entre raio 2,5 e 12 |
| PAUSE/RESUME do host | ✅ estado pausado/retomado |

## Não validado (não declarar)
- FPS real: o painel de testes estava oculto/limitado; medir p50/p95 em sessão de 10 min em desktop e celular físicos (`__S3D__.stats()`).
- Dispositivo físico (toque, pinça, safe areas), 360×640, 768×1024 e paisagem.
- Abertura via iframe do launcher (testado por URL direta + eventos do bridge).
- Falha real de WebGL/perda de contexto (caminho existe, não forçado).

**Status:** funcional no navegador de testes; **não** marcar produção antes de validar FPS e mobile em dispositivo real.
