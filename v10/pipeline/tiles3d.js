// v10 (base: v9): Google Photorealistic 3D Tiles via Cesium ion (asset 2275207), com 3d-tiles-renderer (NASA-AMMOS).
// O token NÃO fica no código-fonte: o build troca __CESIUM_ION_TOKEN__ só na cópia local (local/, fora de qualquer repositório).
import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { CesiumIonAuthPlugin, TileCompressionPlugin, GLTFExtensionsPlugin, TilesFadePlugin } from '3d-tiles-renderer/three/plugins';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export const ION_TOKEN = '__CESIUM_ION_TOKEN__';
export const tokenOk = () => ION_TOKEN.length > 40 && !ION_TOKEN.startsWith('__');

// Transformação ECEF -> cena (data/tiles3d_v9.json, calculada com pyproj; ver _leia).
// Cena: X = leste da grade UTM, Y = altitude ortométrica − zRef, Z = −norte da grade.
export function ecefToScene(T, zRef) {
  const P0 = new THREE.Vector3(...T.P0_ecef_h0), ex = new THREE.Vector3(...T.eixo_x_ecef_por_m_utm_leste),
    ey = new THREE.Vector3(...T.eixo_norte_ecef_por_m_utm_norte), up = new THREE.Vector3(...T.normal_up_ecef);
  // Y = 0 da cena = altitude ortométrica zRef = altura elipsoidal zRef + N (EGM2008)
  const O = P0.clone().addScaledVector(up, zRef + T.ondulacao_geoidal_egm2008_m);
  const M = new THREE.Matrix4().makeBasis(ex, up, ey.clone().negate()).setPosition(O);   // cena -> ECEF
  return M.invert();                                                                      // ECEF -> cena
}

// O plugin ignora as atribuições do ion quando o asset é "externo" (caso do Google): guardamos aqui para exibir
// (logo do Cesium ion, logo do Google e aviso de uso não comercial do token padrão).
class IonAuthComCreditos extends CesiumIonAuthPlugin {
  _initializeFromAsset(json) {
    super._initializeFromAsset(json);
    if (json.attributions) this._attributions = json.attributions.map((a) => ({ value: a.html, type: 'html', collapsible: a.collapsible }));
  }
}

export function createTiles({ T, zRef, camera, renderer, isMobile, draco, onNeeds, onError }) {
  const tiles = new TilesRenderer();
  tiles.registerPlugin(new IonAuthComCreditos({ apiToken: ION_TOKEN, assetId: String(T.asset_ion), autoRefreshToken: true }));
  // decodificador Draco embutido no HTML (sem CDN): o LoadingManager troca os nomes de arquivo por data: URLs
  const mgr = new THREE.LoadingManager();
    const dl = new DRACOLoader(mgr); dl.setDecoderPath(draco);
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: dl }));
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new TilesFadePlugin());
  // ajuste para celular: menos detalhe e cache menor
  // v9.1: SEM maxDepth. Na v9 inicial o celular tinha maxDepth = 22, mas a malha 3D de verdade do Google nesta área
  // está nos níveis 22–25 (geometricError ≤ 4 m); com o corte em 22 só apareciam os níveis planos (≥ 16 m, "foto de satélite").
  // O detalhe no celular é controlado só pelo errorTarget (o plugin do Google força 20 ao carregar o tileset raiz; reaplicamos depois) e pelo cache.
  tiles.maxDepth = Infinity;
  if ('maxJobsPerOrigin' in tiles.downloadQueue) tiles.downloadQueue.maxJobsPerOrigin = isMobile ? 6 : 10;
  tiles.lruCache.minSize = isMobile ? 300 : 900; tiles.lruCache.maxSize = isMobile ? 500 : 1500;
  if ('maxBytesSize' in tiles.lruCache) { tiles.lruCache.minBytesSize = (isMobile ? 120 : 300) * 2 ** 20; tiles.lruCache.maxBytesSize = (isMobile ? 200 : 500) * 2 ** 20; }
  tiles.group.matrixAutoUpdate = false;
  tiles.group.matrix.copy(ecefToScene(T, zRef));
  tiles.group.matrixWorldNeedsUpdate = true;
  tiles.group.name = 'Google_3D_Tiles';
  tiles.setCamera(camera); tiles.setResolutionFromRenderer(camera, renderer);
  const stats = { modelos: 0, erros: 0, rootOk: false };
  tiles.addEventListener('needs-update', onNeeds);
  tiles.addEventListener('load-model', (e) => {
    stats.modelos++;
    e.scene.traverse((o) => { if (o.material) { o.material.toneMapped = false; o.castShadow = false; o.receiveShadow = false; } });
    onNeeds();
  });
  tiles.addEventListener('load-root-tileset', () => { stats.rootOk = true; tiles.errorTarget = isMobile ? 24 : 16; onNeeds(); });
  tiles.addEventListener('load-error', (e) => { stats.erros++; if (!e.tile) onError(e.error); });
  return { tiles, stats };
}
