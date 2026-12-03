import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Funde os Meshes estáticos filhos diretos de `group` que compartilham material e flags de sombra.
 * Sub-grupos (flores, cachos, hastes) não são tocados: eles são animados pelo `update` do componente.
 * Premissa: geometrias originais são criadas pelo próprio componente (não compartilhadas com outros),
 * por isso são descartadas após a fusão.
 * Retorna o número de draw calls removidas.
 */
export function mergeStaticMeshes(group: THREE.Group): number {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of group.children) {
    if (!(child as THREE.Mesh).isMesh || (child as THREE.InstancedMesh).isInstancedMesh || (child as THREE.SkinnedMesh).isSkinnedMesh) continue;
    const mesh = child as THREE.Mesh;
    if (mesh.userData.noMerge || mesh.userData.animated || Array.isArray(mesh.material)) continue;
    const key = `${mesh.material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
    const list = buckets.get(key) ?? [];
    list.push(mesh);
    buckets.set(key, list);
  }

  let removed = 0;
  for (const [, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const prepared = meshes.map((mesh) => {
      mesh.updateMatrix(); // matrix só é atualizada no render; sem isso as peças colapsam na origem
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrix);
      return geometry;
    });
    const merged = mergeGeometries(prepared, false);
    for (const geometry of prepared) geometry.dispose();
    if (!merged) continue; // atributos incompatíveis: mantém os meshes originais
    const sample = meshes[0];
    const mesh = new THREE.Mesh(merged, sample.material);
    mesh.castShadow = sample.castShadow;
    mesh.receiveShadow = sample.receiveShadow;
    mesh.name = `${group.name || 'static'}:merged`;
    const originals = new Set(meshes.map((m) => m.geometry));
    for (const m of meshes) group.remove(m);
    for (const geometry of originals) geometry.dispose();
    group.add(mesh);
    removed += meshes.length - 1;
  }
  return removed;
}

/**
 * Aplica `mergeStaticMeshes` em toda a árvore, sem entrar em `skip` (objetos animados por frame).
 * Use para componentes com muitos meshes pequenos estáticos (lótus, cachos, pétalas).
 */
export function mergeStaticTree(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): number {
  let removed = 0;
  const visit = (node: THREE.Object3D) => {
    if (node instanceof THREE.Group) removed += mergeStaticMeshes(node as THREE.Group);
    for (const child of node.children) {
      if (!skip.has(child) && !child.userData.animated) visit(child);
    }
  };
  visit(root);
  return removed;
}

/** Marca um objeto como animado por frame: a fusão estática nunca o incorpora. */
export function markAnimated<T extends THREE.Object3D>(object: T): T {
  object.userData.animated = true;
  return object;
}
