// Geometry work for the kit: closed ink outlines, and baking many small pieces
// into a few big ones so they are cheap to draw.

import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * A copy of a shape for drawing its outline. Every vertex carries `ink`: which
 * way to push it, how far as a multiple of the line width, and the line weight
 * itself last. Corners that share a position get the same push, so the shell
 * stays closed at hard edges.
 */
export const inkShell = (geometry: THREE.BufferGeometry, line: number): THREE.BufferGeometry => {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const corners = new Map<string, {faces: THREE.Vector3[]; push: THREE.Vector3}>()
  const at: {faces: THREE.Vector3[]; push: THREE.Vector3}[] = []
  const round = (value: number) => Math.round(value * 1e5)
  for (let i = 0; i < position.count; i++) {
    const key = `${round(position.getX(i))},${round(position.getY(i))},${round(position.getZ(i))}`
    let corner = corners.get(key)
    if (!corner) corners.set(key, (corner = {faces: [], push: new THREE.Vector3()}))
    at.push(corner)
    const facing = new THREE.Vector3().fromBufferAttribute(normal, i)
    // Count each direction once, however many triangles happen to meet here.
    if (facing.lengthSq() > 0 && !corner.faces.some(face => face.dot(facing) > 0.999)) corner.faces.push(facing.normalize())
  }
  for (const {faces, push} of corners.values()) {
    for (const face of faces) push.add(face)
    if (push.lengthSq() < 1e-6) push.copy(faces[0] ?? push)
    push.normalize()
    // Reach further at a corner, so the faces beside it still move out by a full
    // line width. The limit stops needle tips growing spikes.
    const least = Math.min(1, ...faces.map(face => push.dot(face)))
    push.multiplyScalar(line / Math.max(0.5, least))
  }
  const ink = new Float32Array(position.count * 4).fill(line)
  at.forEach(({push}, i) => push.toArray(ink, i * 4))
  const shell = new THREE.BufferGeometry()
  shell.setIndex(geometry.index)
  shell.setAttribute('position', position)
  shell.setAttribute('ink', new THREE.BufferAttribute(ink, 4))
  return shell
}

/** Where an object sits relative to `parent`, or null if it is not inside it. */
export const placeIn = (object: THREE.Object3D, parent: THREE.Object3D): THREE.Matrix4 | null => {
  const matrix = new THREE.Matrix4()
  for (let at: THREE.Object3D | null = object; at; at = at.parent) {
    if (at === parent) return matrix
    at.updateMatrix()
    matrix.premultiply(at.matrix)
  }
  return null
}

/** Materials with the same key look the same, so their pieces can become one mesh. */
export const materialKey = (material: THREE.Material): string => {
  if (!(material instanceof THREE.MeshBasicMaterial)) return material.uuid
  const {color, map, side, fog, transparent, opacity, blending, depthWrite, depthTest, vertexColors, wireframe} = material
  return ['basic', color.r, color.g, color.b, map?.uuid, side, fog, transparent, opacity, blending, depthWrite, depthTest, vertexColors, wireframe].join('|')
}

/** The attributes a material needs. Merging demands that every piece has the same ones. */
const needed = (material: THREE.Material): string[] => {
  const {map, vertexColors} = material as THREE.MeshToonMaterial
  return ['position', 'normal', ...(map ? ['uv'] : []), ...(vertexColors ? ['color'] : [])]
}

/** Whether a mesh can be merged at all. See-through pieces must stay apart to be sorted, unless they only add light. */
export const canMerge = (mesh: THREE.Mesh): boolean => {
  const {geometry, material} = mesh
  if (Array.isArray(material) || !mesh.visible) return false
  if (material.transparent && material.blending !== THREE.AdditiveBlending) return false
  return needed(material).every(name => geometry.attributes[name]) && Object.keys(geometry.morphAttributes).length === 0
}

export type Piece = {geometry: THREE.BufferGeometry; matrix: THREE.Matrix4}

const bake = ({geometry, matrix}: Piece, names: string[]): THREE.BufferGeometry => {
  const baked = new THREE.BufferGeometry()
  for (const name of names) baked.setAttribute(name, geometry.attributes[name].clone())
  // Some shapes come with an index and some without. Give every one an index.
  const count = geometry.attributes.position.count
  const index = geometry.index ? Array.from(geometry.index.array) : Array.from({length: count}, (_, i) => i)
  // A mirrored piece would turn inside out, so reverse its triangles.
  if (matrix.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]
  baked.setIndex(index)
  const {ink} = baked.attributes
  if (ink) {
    const turn = new THREE.Matrix3().getNormalMatrix(matrix)
    const push = new THREE.Vector3()
    for (let i = 0; i < ink.count; i++) {
      push.fromBufferAttribute(ink, i)
      const length = push.length()
      push.applyMatrix3(turn).setLength(length)
      ink.setXYZ(i, push.x, push.y, push.z)
    }
  }
  return baked.applyMatrix4(matrix)
}

/** Joins pieces into one shape, each moved to where its matrix puts it. */
export const joinPieces = (pieces: Piece[], names: string[]): THREE.BufferGeometry =>
  mergeGeometries(pieces.map(piece => bake(piece, names)))

export const joinFor = (pieces: Piece[], material: THREE.Material) => joinPieces(pieces, needed(material))
