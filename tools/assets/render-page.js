/* Página de renderizado: carga un .glb y lo proyecta en isométrico.
   Se ejecuta dentro del navegador headless (lo lanza scripts/build-assets.mjs).
   No forma parte del juego: es una herramienta de autor. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Cámara isométrica: misma inclinación que el tablero (2:1), para que los objetos
// se asienten en las casillas sin parecer pegados.
const TILE_W = 40;
const TILE_H = 24;
const ELEVACION = Math.atan2(TILE_H, TILE_W); // ≈ 31° sobre el plano

let renderer, scene, camera, modelo, mixer, reloj;
const CLIPS = new Map();

/** Prepara el render con el tamaño pedido. */
export function init({ size = 96, ancho = TILE_W, alto = TILE_H } = {}) {
  void ancho;
  void alto;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Exposición y relleno subidos: los modelos de catálogo venían mucho más oscuros que el
  // terreno pastel (árboles r48 g64 b23 frente a hierba r143 g179 b135). Medido con
  // assets-check: el sprite debe acercarse al terreno, no ser el doble de oscuro.
  renderer.toneMappingExposure = 1.45;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();

  // cámara ortográfica en ángulo isométrico, mirando al origen
  const d = 8;
  camera = new THREE.OrthographicCamera(-d, d, d, -d, 0.1, 100);
  const azimut = Math.PI / 4; // 45°: vista de esquina, como el resto del tablero
  const radio = 12;
  camera.position.set(
    Math.cos(azimut) * Math.cos(ELEVACION) * radio,
    Math.sin(ELEVACION) * radio,
    Math.sin(azimut) * Math.cos(ELEVACION) * radio
  );
  camera.lookAt(0, 0, 0);

  // luz: sol cálido + relleno frío del cielo (el mismo esquema que el tablero dibujado)
  const sol = new THREE.DirectionalLight(0xfff6e6, 2.1); // sol algo más suave y cálido
  sol.position.set(4, 8, 3);
  sol.castShadow = true;
  sol.shadow.mapSize.set(512, 512);
  sol.shadow.camera.left = -4;
  sol.shadow.camera.right = 4;
  sol.shadow.camera.top = 4;
  sol.shadow.camera.bottom = -4;
  sol.shadow.bias = -0.0015;
  scene.add(sol);
  scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x6a7a52, 2.1)); // relleno más alto y menos verde
  const relleno = new THREE.DirectionalLight(0xbfd4ff, 0.7);
  relleno.position.set(-5, 3, -4);
  scene.add(relleno);

  reloj = new THREE.Clock();
  return true;
}

/** Carga un modelo desde una URL (blob o http). */
export async function cargar(url) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  if (modelo) scene.remove(modelo);
  modelo = gltf.scene;
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    // materiales: sin brillos metálicos (es low-poly estilizado)
    if (o.material) {
      o.material.metalness = 0;
      o.material.roughness = 0.85;
    }
  });
  scene.add(modelo);
  CLIPS.clear();
  for (const clip of gltf.animations ?? []) CLIPS.set(clip.name, clip);
  mixer = gltf.animations?.length ? new THREE.AnimationMixer(modelo) : null;
  return {
    animaciones: (gltf.animations ?? []).map((a) => a.name),
    mallas: gltf.scene.children.length,
  };
}

/** Escala y centra el modelo para que su base quede en el origen. */
export function encajar(escala = 1) {
  if (!modelo) return null;
  modelo.scale.setScalar(1);
  modelo.position.set(0, 0, 0);
  modelo.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(modelo);
  const tam = caja.getSize(new THREE.Vector3());
  const centro = caja.getCenter(new THREE.Vector3());
  // normaliza por la dimensión mayor y aplica la escala pedida
  const mayor = Math.max(tam.x, tam.y, tam.z) || 1;
  const k = (2.0 / mayor) * escala;
  modelo.scale.setScalar(k);
  modelo.position.set(-centro.x * k, -caja.min.y * k, -centro.z * k);
  modelo.updateMatrixWorld(true);
  const caja2 = new THREE.Box3().setFromObject(modelo);
  // La cámara se ajusta EXACTAMENTE a la caja del objeto: si no, un árbol pequeño en una
  // cámara fija de 8 unidades sale como un punto de 3 píxeles.
  const tam2 = caja2.getSize(new THREE.Vector3());
  const centro2 = caja2.getCenter(new THREE.Vector3());
  const alto = Math.max(tam2.x, tam2.y, tam2.z) * 0.62;
  camera.left = -alto;
  camera.right = alto;
  camera.top = alto;
  camera.bottom = -alto;
  camera.near = 0.1;
  camera.far = 100;
  camera.updateProjectionMatrix();
  // el objetivo de la cámara se centra en el objeto
  const azimut = Math.PI / 4;
  const radio = 12;
  camera.position.set(
    centro2.x + Math.cos(azimut) * Math.cos(ELEVACION) * radio,
    centro2.y + Math.sin(ELEVACION) * radio,
    centro2.z + Math.sin(azimut) * Math.cos(ELEVACION) * radio
  );
  camera.lookAt(centro2);
  return {
    alto: +(caja2.max.y - caja2.min.y).toFixed(3),
    ancho: +(caja2.max.x - caja2.min.x).toFixed(3),
    encuadre: +alto.toFixed(3),
  };
}

/** Reproduce una animación concreta y la deja en el instante `t` (0..1). */
export function pose(nombreAccion, t) {
  if (!mixer || !nombreAccion) return false;
  // se guardan los clips al cargar para poder buscarlos por nombre
  const clip = CLIPS.get(nombreAccion);
  if (!clip) return false;
  mixer.stopAllAction();
  const accion = mixer.clipAction(clip);
  accion.reset();
  accion.play();
  const dur = clip.duration || 1;
  mixer.setTime(Math.max(0, Math.min(1, t)) * dur * 0.999);
  return true;
}

/** Gira el modelo sobre su eje vertical (para las 8 orientaciones del decorado). */
export function girar(radianes) {
  if (!modelo) return false;
  modelo.rotation.y = radianes;
  modelo.updateMatrixWorld(true);
  return true;
}

/** Dibuja un fotograma y devuelve el PNG en base64. */
export function capturar() {
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

/** Fija el instante del mezclador directamente (para animaciones ya cargadas). */
export function fijarTiempo(segundos) {
  if (mixer) mixer.setTime(segundos);
}

export { THREE, TILE_W, TILE_H };
