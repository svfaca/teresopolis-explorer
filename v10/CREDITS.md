# Teresópolis Explorer v10: créditos e licenças

## Dados
- **Contornos de prédios**: Overture Maps Foundation, release 2026-11-18 (tema buildings), **ODbL 1.0** (inclui dados © OpenStreetMap contributors e outras fontes listadas pela Overture).
- **Alturas dos prédios**: Google Open Buildings 2.5D Temporal (2023), **CC BY 4.0**. Altura = percentil 75 dos pixels dentro do contorno com presença > 0,5, depois corrigida (ver regra no README da v10).
- **Ruas, calçadas (geradas por regra), piscinas, árvores pontuais**: © OpenStreetMap contributors, **ODbL 1.0** (API 0.6 /map, baixado em 13/12/2026).
- **Relevo**: Copernicus GLO-30 (© DLR/ESA, Airbus; licença Copernicus DEM) refinado com curvas de nível IBGE BC25_RJ (dado público IBGE).
- **Ortofoto**: IBGE, Ortofotomosaico RJ25 2006, 1 m (dado público IBGE, uso livre com citação).
- **Vegetação (NDVI)**: Copernicus Sentinel-2 L2A, 20/08/2026 (dados Copernicus, uso livre).
- **Modo Google 3D**: Google Photorealistic 3D Tiles via Cesium ion (termos do Google Maps Platform / Cesium ion; logos e atribuição exibidos na tela).

## Modelos 3D e texturas
| Asset | Arquivos | Fonte | Licença |
|---|---|---|---|
| Kenney **Car Kit** 3.1 | assets/cars/*.glb, assets/cars/Textures/colormap.png | https://kenney.nl/assets/car-kit | **CC0 1.0** |
| Kenney **Mini Characters** 2.0 (personagem character-male-a, com animações idle/walk/sprint/jump/fall) | assets/character/character-male-a.glb, assets/character/Textures/colormap.png | https://kenney.nl/assets/mini-characters | **CC0 1.0** |
| Kenney **Nature Kit** 2.1 | assets/trees/*.glb | https://kenney.nl/assets/nature-kit | **CC0 1.0** |
| ambientCG **Asphalt025C** (1K) | assets/tex/asphalt_* | https://ambientcg.com/a/Asphalt025C | **CC0 1.0** |
| ambientCG **Concrete034** (1K) | assets/tex/concrete_* | https://ambientcg.com/a/Concrete034 | **CC0 1.0** |
| ambientCG **PavingStones130** (1K) | assets/tex/paving_* | https://ambientcg.com/a/PavingStones130 | **CC0 1.0** |
| Draco decoder (three.js r187) | assets/draco/* | three.js / Google Draco | MIT / Apache-2.0 |

Software: three.js r187 (MIT), 3d-tiles-renderer 0.5.4 (Apache-2.0).
