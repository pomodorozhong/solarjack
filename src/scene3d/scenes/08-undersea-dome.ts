import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {REST, TOP} from '../layout.ts'
import {edgeOf} from '../table.ts'
import {drape, frontOf, loft, oval, sweep, tint, tube, type Ring} from '../shapes.ts'
import {PI, base} from './props.ts'

// The water the distance fades into. The fog, the sky and the painted sea all meet in it.
const WATER = '#14709a'
const BRASS = '#f2964a'
const COPPER = '#b9683a'
const WOOD = '#7a4630'
const SAND = '#7fa3a2'
const CORAL: Col[] = ['#f2667a', '#f59148', '#f2c04e', '#a868cc']

// The dome: its radius and where its middle is. The player sits inside it.
const R = 5.6
const MID = -1.4
const SUN: Vec = [2.2, 8, 4.2]

/** A point on the dome. `turn` is the way round from straight behind the dealer; `rise` is up from the floor. */
const onDome = (turn: number, rise: number, r = R): Vec => [Math.sin(turn) * Math.cos(rise) * r, Math.sin(rise) * r, MID - Math.cos(turn) * Math.cos(rise) * r]

const group = (k: Kit, x: number, y: number, z: number, ry = 0, parent: THREE.Object3D = k.root) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

/** A stretched, simple ball: leaves, fins, fish. */
const blob = (k: Kit, c: Col | THREE.Material, at: Vec, size: Vec, o: Parameters<Kit['add']>[5] = {}) => {
  // Small ones need few faces, and there are thousands of them.
  const small = Math.max(...size) < 0.3
  const mesh = k.add(new THREE.SphereGeometry(1, small ? 7 : 20, small ? 5 : 14), c, ...at, o)
  mesh.scale.set(...size)
  return mesh
}

/** A rivet, bolt head or knob: a small ball with few faces, since there are hundreds. */
const knob = (k: Kit, r: number, c: Col, x: number, y: number, z: number, o: Parameters<Kit['add']>[5] = {}) =>
  k.add(new THREE.SphereGeometry(r, 8, 6), c, x, y, z, {cast: false, line: 0.4, ...o})

// --- Rippling light ----------------------------------------------------------

let web: THREE.DataTexture | null = null

/** A net of bright lines that repeats without a seam, made once and kept, as the particle pictures are. */
const lightWeb = () => {
  if (web) return web
  const size = 256
  const cells = 5
  const spots: [number, number][] = []
  for (let i = 0; i < cells * cells; i++) {
    const jog = (n: number) => 0.5 + 0.42 * Math.sin(i * n + n)
    spots.push([((i % cells) + jog(12.9)) / cells, (Math.floor(i / cells) + jog(7.23)) / cells])
  }
  const data = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Bend the net a little, or its lines are too straight for water.
      const u = x / size + 0.018 * Math.sin((y / size) * PI * 6) + 0.01 * Math.sin((y / size) * PI * 10 + 1)
      const v = y / size + 0.018 * Math.sin((x / size) * PI * 6 + 2)
      let [first, second] = [9, 9]
      for (const [sx, sy] of spots) {
        const dx = u - sx - Math.round(u - sx)
        const dy = v - sy - Math.round(v - sy)
        const far = Math.hypot(dx, dy)
        if (far < first) [first, second] = [far, first]
        else if (far < second) second = far
      }
      data[y * size + x] = 255 * Math.max(0, 1 - (second - first) / 0.12)
    }
  }
  web = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  web.wrapS = web.wrapT = THREE.RepeatWrapping
  web.magFilter = THREE.LinearFilter
  web.minFilter = THREE.LinearMipmapLinearFilter
  web.generateMipmaps = true
  web.anisotropy = 4
  web.needsUpdate = true
  return web
}

/** Replaces one piece of a shader, and complains if it is no longer there. */
const swap = (source: string, from: string, to: string): string => {
  if (!source.includes(from)) throw new Error(`the shader no longer contains: ${from}`)
  return source.replace(from, () => to)
}

/**
 * Lets the sea's moving net of light fall on everything the sun reaches: deck, table, dealer and sand.
 * It is added to the materials themselves, so it bends over shapes and stops where a shadow starts.
 * The cards are made later and stay clean.
 */
const ripple = (k: Kit) => {
  const time = {value: 0}
  k.tick(now => (time.value = now))
  // On something as narrow as the rail the wide net shows only as odd patches. Brass has a finer one, so
  // that whole lines are seen, drawn in a tone of its own, as brass is already near full light.
  const brass = k.mat(BRASS)
  // On the diver any net looks like a pattern on the cloth, so his suit and helmet stay clean.
  const clean = new Set<THREE.Material>([k.mat(k.def.dealer.cloth), k.mat(k.def.dealer.shell!)])
  const seen = new Set<THREE.Material>()
  k.root.traverse(object => {
    const material = (object as THREE.Mesh).material
    if (!(material instanceof THREE.MeshToonMaterial) || material.transparent || seen.has(material)) return
    seen.add(material)
    // The card back is shared with the cards.
    const isSand = material.name === 'sand'
    if ((material.map && !isSand) || clean.has(material)) return
    const fine = {value: material === brass ? 1 : 0}
    const before = material.onBeforeCompile
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.uniforms.seaTime = time
      shader.uniforms.seaWeb = {value: lightWeb()}
      shader.uniforms.seaFine = fine
      let vertex = swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vSea;')
      vertex = swap(vertex, '#include <project_vertex>', '#include <project_vertex>\nvSea = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;')
      shader.vertexShader = vertex
      const slope = `vec2( ${(SUN[0] / SUN[1]).toFixed(3)}, ${(SUN[2] / SUN[1]).toFixed(3)} )`
      let source = swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vSea;\nuniform float seaTime;\nuniform float seaFine;\nuniform sampler2D seaWeb;')
      source = swap(
        source,
        'lit /= max( 1.0, max( lit.r, max( lit.g, lit.b ) ) );',
        `vec2 seaAt = ( vSea.xz - vSea.y * ${slope} ) / mix( 2.6, 1.3, seaFine );
	vec2 seaBend = 0.035 * sin( seaAt.yx * 7.0 + seaTime * vec2( 0.9, 0.7 ) );
	float seaNet = smoothstep( 0.63 + 0.17 * seaFine, 0.7 + 0.17 * seaFine, texture2D( seaWeb, seaAt + seaBend + seaTime * vec2( 0.012, 0.008 ) ).r );
	float seaWide = 0.45 * smoothstep( 0.6, 0.7, texture2D( seaWeb, seaAt.yx * 0.71 - seaBend + seaTime * vec2( -0.01, 0.013 ) ).r );
	float seaLit = smoothstep( 0.5, 0.9, toonShadow );
	${isSand ? 'seaLit *= 1.0 - smoothstep( 5.0, 13.0, vFogDepth );' : ''}
	lit *= 1.0 + max( seaNet, seaWide ) * seaLit * ( 1.0 - seaFine ) * vec3( 0.5, 0.66, 0.68 );
	lit /= max( 1.0, max( lit.r, max( lit.g, lit.b ) ) );
	lit = mix( lit, vec3( 1.0, 0.76, 0.42 ), seaNet * seaLit * seaFine * 0.3 );`,
      )
      if (isSand) {
        // The combed lines melt into one tone and then into the water, long before the sand's edge. Left
        // as they are, they draw a horizon, and it looks like the top of the sea from a pier.
        source = swap(source, '#include <map_fragment>', `#include <map_fragment>
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${new THREE.Color(SAND).toArray().map(v => v.toFixed(4)).join(', ')} ), smoothstep( 5.0, 12.0, vFogDepth ) );`)
        source = swap(source, '#include <fog_fragment>', `#include <fog_fragment>
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( 7.0, 19.0, vFogDepth ) );`)
      }
      shader.fragmentShader = source
    }
    material.customProgramCacheKey = () => (isSand ? 'undersea-sand' : 'undersea-ripple')
  })
}

// --- The open sea ----------------------------------------------------------------

/** The far water, painted round the front of the scene: bands of light and ridges. */
const farSea = (k: Kit) => {
  const [w, h] = [3072, 1024]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  const [top, low] = [50, -8]
  const row = (degrees: number) => ((top - degrees) / (top - low)) * h
  const mix = (from: Col, to: Col, t: number) => new THREE.Color(from).lerp(new THREE.Color(to), t).getStyle()
  c.fillStyle = WATER
  c.fillRect(0, 0, w, h)
  // Lighter water towards the surface, in flat steps with wavy edges.
  const steps = 9
  for (let i = 1; i <= steps; i++) {
    c.fillStyle = mix(WATER, '#8fe6e4', (i / steps) ** 1.3 * 0.85)
    c.beginPath()
    c.moveTo(0, 0)
    for (let x = 0; x <= w; x += 16) c.lineTo(x, row(3 + i * 4.4 + Math.sin(x * 0.0061 + i * 1.7) * 1.1 + Math.sin(x * 0.0143 + i) * 0.5))
    c.lineTo(w, 0)
    c.fill()
  }
  // Ridges, paler with distance and dissolving into the water at the foot.
  const ridge = (high: number, color: Col, seed: number) => {
    const fill = c.createLinearGradient(0, row(high + 3), 0, row(-0.5))
    fill.addColorStop(0, new THREE.Color(color).getStyle())
    fill.addColorStop(1, WATER)
    c.fillStyle = fill
    const edge = (x: number) => high * (0.55 + 0.3 * Math.sin(x * 0.0047 + seed) + 0.17 * Math.sin(x * 0.0131 + seed * 3) + 0.07 * Math.sin(x * 0.041 + seed))
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) c.lineTo(x, row(edge(x)))
    c.lineTo(w, h)
    c.fill()
  }
  ridge(9, '#2486ae', 1.3)
  ridge(6, '#1c779f', 4.1)
  ridge(3.6, '#13668f', 2.2)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const wide = 3.84
  const rad = PI / 180
  const sea = new THREE.Mesh(
    new THREE.SphereGeometry(60, 48, 20, 1.5 * PI - wide / 2, wide, (90 - top) * rad, (top - low) * rad),
    new THREE.MeshBasicMaterial({map, side: THREE.BackSide, fog: false, depthWrite: false}),
  )
  // Centred on the eye, so the painted horizon is the real one.
  sea.position.set(0, 1.4, 1.31)
  sea.renderOrder = -0.5
  k.root.add(sea)
}

/** Sand combed into ripples by the current. */
const sand = (k: Kit) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = SAND
  c.fillRect(0, 0, 512, 512)
  c.lineCap = 'round'
  for (let i = 0; i < 8; i++) {
    for (const [color, width, down] of [['#96b7ae', 12, -12], ['#658e95', 13, 0]] as const) {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      for (let x = -16; x <= 528; x += 16) c.lineTo(x, i * 64 + 32 + down + Math.sin((x / 512) * PI * 4 + i * 0.8) * 11)
      c.stroke()
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(34, 34)
  map.anisotropy = 16
  const material = k.mat('#ffffff', {map})
  material.name = 'sand'
  k.add(new THREE.PlaneGeometry(120, 120), material, 0, -0.03, 0, {rx: -PI / 2, rz: 0.5, outline: false, cast: false})
}

/** Sunbeams that fade out before they reach anything, breathing slowly. */
const beams = (k: Kit) => {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const c = canvas.getContext('2d')!
  const fade = c.createLinearGradient(0, 0, 0, 256)
  for (const [at, light] of [[0, 0], [0.18, 1], [0.5, 0.6], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${light})`)
  c.fillStyle = fade
  // Wider at the foot, with a brighter core.
  for (const [a, b] of [[14, 0], [24, 14]]) {
    c.globalAlpha = 0.5
    c.beginPath()
    for (const [x, y] of [[a, 0], [64 - a, 0], [64 - b, 256], [b, 256]]) c.lineTo(x, y)
    c.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  const places = [[-10.5, -13, 1.5], [-7.4, -10, 0.8], [-3.9, -12, 1.1], [2.6, -13, 0.9], [5.2, -10.5, 1.4], [8.4, -12, 0.8], [11.5, -9, 1.5], [-12, -6, 1.2]]
  for (let set = 0; set < 3; set++) {
    const material = new THREE.MeshBasicMaterial({map, color: '#a8f0f4', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false})
    k.batch(() => {
      places.forEach(([x, z, w], i) => {
        if (i % 3 === set) k.add(new THREE.PlaneGeometry(w, 9), material, x, 5.2, z, {outline: false, cast: false, rz: -0.27, ry: -Math.atan2(x, -z) * 0.8})
      })
    })
    k.tick(time => (material.opacity = 0.2 + Math.sin(time * (0.35 + set * 0.12) + set * 2.1) * 0.09))
  }
}

// --- What grows outside -------------------------------------------------------------

/** Three strands of kelp in three joints, each joint swaying a little after the one below. */
const kelp = (k: Kit, x: number, z: number, h: number, c: Col) => {
  const joints = 3
  const step = h / joints
  const phase = x * 1.7 + z
  let parent = group(k, x, -0.05, z)
  const chain: THREE.Group[] = []
  const strands = [0, 1, 2].map(i => [Math.sin(i * 2.1 + x) * 0.28, Math.cos(i * 2.1 + x) * 0.28, 1 - i * 0.16])
  for (let j = 0; j < joints; j++) {
    const g = j ? group(k, 0, step, 0, 0, parent) : parent
    chain.push(g)
    k.batch(() => {
      strands.forEach(([dx, dz, tall], s) => {
        if (j === joints - 1 && s === 2) return
        const o = {parent: g, cast: false, line: 0.6}
        k.cyl(0.024 - j * 0.005, 0.03 - j * 0.005, step * 1.06, c, dx, step / 2, dz, {...o, seg: 6})
        for (let n = 0; n < 6; n++) {
          const side = n % 2 ? 1 : -1
          const long = (0.3 - j * 0.045) * tall
          blob(k, c, [dx + side * long * 0.62, step * (n + 0.6) / 6 + long * 0.45, dz], [0.062, long * 0.78, 0.016], {...o, rz: side * -0.95, ry: s * 0.7 - 0.6})
        }
        if (j === joints - 1) blob(k, c, [dx, step * 1.15, dz], [0.05, 0.28, 0.016], o)
      })
    }, g)
    parent = g
  }
  k.tick(time => chain.forEach((g, j) => (g.rotation.z = (j ? 0.03 : 0) + Math.sin(time * 0.75 + phase - j * 0.75) * (0.03 + j * 0.03))))
}

const quiet = {cast: false, line: 0.7}

/** Staghorn: every limb forks, and the tips are pale. */
const staghorn = (k: Kit, at: Vec, h: number, c: Col, flat = 1) => {
  const grow = (from: Vec, lean: number, out: number, long: number, thick: number, depth: number) => {
    const to: Vec = [from[0] + Math.sin(lean) * long, from[1] + Math.cos(lean) * long, from[2] + out * long * flat]
    k.limb(from, to, thick, c, quiet)
    if (!depth) return void blob(k, tint(c, 0.6), to, [thick * 1.2, thick * 1.2, thick * 1.2], {...quiet, outline: false})
    for (const side of [-1, 1]) grow(to, lean + side * (0.32 + k.rand() * 0.25), out + (k.rand() - 0.5) * 0.9, long * (0.68 + k.rand() * 0.16), thick * 0.74, depth - 1)
  }
  for (const lean of [-0.55, 0.05, 0.6]) grow(at, lean, (k.rand() - 0.5) * 0.7, h * 0.36, h * 0.062, 2)
}

/** A sea fan: one flat net of twigs on a short stalk. */
const seaFan = (k: Kit, [x, y, z]: Vec, h: number, c: Col, ry: number) => {
  const g = group(k, x, y, z, ry)
  const o = {...quiet, parent: g, line: 0.5}
  k.limb([0, 0, 0], [0, h * 0.3, 0], h * 0.035, c, o)
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.27
    const end = h * (0.98 - Math.abs(i) * 0.05)
    k.add(tube([[0, h * 0.25, 0], [Math.sin(a * 1.25) * end * 0.55, Math.cos(a) * end * 0.6, 0], [Math.sin(a) * end, Math.cos(a) * end, 0]], [h * 0.03, h * 0.022, h * 0.014], 7, 5), c, 0, 0, 0, o)
  }
  for (const r of [0.5, 0.68, 0.85]) {
    const arc = 1.62
    k.add(new THREE.TorusGeometry(h * r, h * 0.011, 5, 20, arc), c, 0, 0, 0, {...o, rz: PI / 2 - arc / 2, outline: false})
  }
}

/** Tube sponges: a bunch of hollow pipes. */
const sponge = (k: Kit, [x, y, z]: Vec, h: number, c: Col) => {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + x
    const far = i ? h * 0.26 : 0
    const tall = h * (i ? 0.45 + k.rand() * 0.35 : 1)
    const r = h * 0.12
    const [px, pz] = [x + Math.cos(a) * far, z + Math.sin(a) * far]
    k.cyl(r, r * 0.72, tall, c, px, y + tall / 2, pz, {...quiet, seg: 12})
    k.add(new THREE.TorusGeometry(r * 0.88, r * 0.26, 6, 14), tint(c, 0.35), px, y + tall, pz, {...quiet, rx: PI / 2, line: 0.5})
    k.cyl(r * 0.8, r * 0.8, 0.01, tint(c, -0.75), px, y + tall + 0.015, pz, {seg: 12, outline: false, cast: false})
  }
}

/** Brain coral: a dome with winding grooves. */
const brain = (k: Kit, [x, y, z]: Vec, r: number, c: Col) => {
  blob(k, c, [x, y, z], [r, r * 0.8, r], quiet)
  const at = (a: number, up: number): Vec => [x + Math.cos(a) * Math.cos(up) * r, y + Math.sin(up) * r * 0.8, z + Math.sin(a) * Math.cos(up) * r]
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2
    k.add(tube([0.1, 0.4, 0.7, 1, 1.25].map((up, n) => at(a + (n % 2 ? 0.17 : -0.17), up)), [0.4, 0.5, 0.5, 0.45, 0.3].map(v => v * r * 0.09), 6, 4), tint(c, -0.55), 0, 0, 0, {outline: false, cast: false})
  }
}

/** Table coral: thin plates one above another, tipped inwards so that the player sees their tops. */
const plates = (k: Kit, [x, y, z]: Vec, h: number, c: Col, turn: number) => {
  const g = group(k, x, y, z, -turn)
  for (const [up, r, dx] of [[0.35, 0.55, 0.2], [0.68, 0.72, -0.12], [1, 0.46, 0.14]]) {
    const plate = group(k, dx * h, up * h, 0, 0, g)
    plate.rotation.x = 0.42
    k.cyl(h * r, h * r * 0.6, h * 0.1, c, 0, 0, 0, {...quiet, parent: plate, seg: 16})
    k.cyl(h * r * 0.84, h * r * 0.84, 0.012, tint(c, 0.3), 0, h * 0.05, 0, {parent: plate, seg: 16, outline: false, cast: false})
  }
  k.cyl(h * 0.1, h * 0.18, h, c, 0, h / 2, 0, {...quiet, parent: g, seg: 9})
}

/** An anemone: a stout foot under a crown of arms with bright tips. */
const anemone = (k: Kit, [x, y, z]: Vec, h: number, c: Col, tip: Col) => {
  k.cyl(h * 0.3, h * 0.36, h * 0.4, tint(c, -0.3), x, y + h * 0.2, z, {...quiet, seg: 14})
  for (let i = 0; i < 17; i++) {
    const ring = i % 2
    const a = i * 2.4
    const out = (ring ? 0.62 : 0.3) * h
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    const end: Vec = [x + dx * out, y + h * (ring ? 0.78 : 1), z + dz * out]
    k.add(tube([[x + dx * h * 0.16, y + h * 0.36, z + dz * h * 0.16], [x + dx * out * 0.85, y + h * 0.65, z + dz * out * 0.85], end], [h * 0.06, h * 0.05, h * 0.035], 5, 2), c, 0, 0, 0, {...quiet, line: 0.5})
    blob(k, tip, end, [h * 0.058, h * 0.058, h * 0.058], {...quiet, line: 0.4})
  }
}

const ROCKS: Col[] = ['#5f8296', '#4b6c84']
const boulder = (k: Kit, x: number, y: number, z: number, r: number, i: number) => {
  const mesh = k.add(new THREE.DodecahedronGeometry(r, 0), ROCKS[i % 2], x, y, z, {rx: i * 0.7, ry: i * 1.3, cast: false})
  mesh.scale.y = 0.72
}

/** A mound of rock with a small reef on it. `turn` places it round the dome and `r` is how far out. */
const reef = (k: Kit, turn: number, r: number, s: number, pick: number) => {
  const [x, , z] = onDome(turn, 0, r)
  // Sideways is along the glass, so the mound shows its width to the player.
  const [ax, az] = [Math.cos(turn), Math.sin(turn)]
  const at = (side: number, y: number, back = 0): Vec => [x + (ax * side + Math.sin(turn) * back) * s, y * s, z + (az * side - Math.cos(turn) * back) * s]
  const stones = [[-0.95, 0.12, 0.62], [0, 0.22, 0.85], [0.95, 0.1, 0.6], [0.45, 0.05, 0.5]]
  stones.forEach(([side, y, size], i) => {
    const [px, py, pz] = at(side, y, i === 3 ? -0.6 : 0.2)
    boulder(k, px, py, pz, size * s, i + pick)
  })
  const c = (n: number) => CORAL[(pick + n) % CORAL.length]
  const kinds = [
    () => {
      staghorn(k, at(0.05, 0.7), 1.25 * s, c(0))
      brain(k, at(-0.95, 0.42, -0.1), 0.42 * s, c(2))
      sponge(k, at(0.95, 0.4), 0.85 * s, c(3))
    },
    () => {
      seaFan(k, at(0.1, 0.7), 1.5 * s, c(0), -turn)
      plates(k, at(-0.9, 0.35), 0.72 * s, c(1), turn)
      anemone(k, at(0.9, 0.42, -0.1), 0.55 * s, c(3), '#ffe6b0')
    },
    () => {
      sponge(k, at(-0.1, 0.7), 1.15 * s, c(0))
      staghorn(k, at(0.95, 0.4), 0.85 * s, c(1))
      anemone(k, at(-0.95, 0.45, -0.1), 0.6 * s, c(2), '#fff0d0')
    },
  ]
  kinds[pick % 3]()
  // Shells, pebbles and tufts of weed at its foot.
  for (let i = 0; i < 6; i++) {
    const [px, , pz] = at((i - 2.5) * 0.55, 0, -0.75 - (i % 3) * 0.2)
    if (i % 2) boulder(k, px, 0.02, pz, 0.1 * s, i)
    else for (const lean of [-0.4, 0, 0.45]) blob(k, '#3fa07c', [px + lean * 0.2, 0.16 * s, pz], [0.035 * s, 0.24 * s, 0.02 * s], {...quiet, line: 0.5, rz: -lean})
  }
}

// --- What swims outside ---------------------------------------------------------------

/** A fish facing +x: body, stripe, tail, fins and an eye on each side. */
const fish = (k: Kit, parent: THREE.Object3D, at: Vec, ry: number, s: number, c: Col, fin: Col) => {
  const g = group(k, ...at, ry, parent)
  const o = {parent: g, cast: false, line: 0.6}
  k.add(loft([[-0.2, 0.018, 0.03], [-0.1, 0.035, 0.075], [0.03, 0.05, 0.11], [0.13, 0.042, 0.085], [0.2, 0.012, 0.02]], {power: 2, seg: 10, steps: 2}).rotateZ(-PI / 2).rotateX(PI / 2), c, 0, 0, 0, o)
  for (const up of [-1, 1]) blob(k, fin, [-0.26, up * 0.05, 0], [0.085, 0.034, 0.01], {...o, rz: up * -0.75})
  blob(k, fin, [-0.02, 0.115, 0], [0.085, 0.04, 0.01], {...o, rz: -0.25})
  for (const side of [-1, 1]) {
    blob(k, '#10202c', [0.125, 0.022, side * 0.04], [0.017, 0.017, 0.009], {...o, outline: false})
  }
  g.scale.setScalar(s)
}

/** Shoals that circle the dome, so some are always passing. */
const shoals = (k: Kit) => {
  const kinds: [Col, Col, number, number, number][] = [
    ['#f2c04e', '#f59148', 7.4, 2.5, 0.075],
    ['#f2667a', '#ffd9a0', 9.4, 3.4, -0.05],
    ['#bfeaf0', '#5fb4cc', 11.5, 4.6, 0.06],
  ]
  kinds.forEach(([c, fin, r, y, speed], kind) => {
    const g = group(k, 0, y, MID)
    k.batch(() => {
      for (let i = 0; i < 20; i++) {
        // Five loose groups rather than an even ring.
        const a = Math.floor(i / 4) * ((PI * 2) / 5) + (i % 4) * 0.1 + k.rand() * 0.04
        const far = r + (k.rand() - 0.5) * 1.1
        const way = speed > 0 ? -a - PI / 2 : -a + PI / 2
        fish(k, g, [Math.cos(a) * far, (k.rand() - 0.5) * 1.1, Math.sin(a) * far], way + PI, 1 + k.rand() * 0.5, c, fin)
      }
    }, g)
    // Turning by a rising angle carries +x towards -z, so the fish face against their own angle.
    k.tick((time, delta) => {
      g.rotation.y += delta * speed
      g.position.y = y + Math.sin(time * 0.6 + kind * 2) * 0.12
    })
  })
}

/** A whale passing in the blue, its tail beating slowly. */
const whale = (k: Kit) => {
  const g = group(k, 7.1, 4.2, -15, -0.12)
  g.rotation.z = 0.06
  const skin = '#2f5f88'
  const o = {parent: g, cast: false}
  // Lofted from tail to nose, then laid along x with its nose to the left.
  const lie = (shape: THREE.BufferGeometry) => shape.rotateY(PI / 2).rotateZ(PI / 2)
  k.batch(() => {
    const body: Ring[] = [[-2.3, 0.2, 0.2, 0], [-1.2, 0.52, 0.5], [0.4, 0.86, 0.84], [1.9, 0.84, 0.76], [2.9, 0.6, 0.5], [3.35, 0.2, 0.18]]
    k.add(lie(loft(body, {power: 2.1, seg: 28})), skin, 0, 0, 0, o)
    // The pale throat, a sheet fitted to the belly, and the grooves along it.
    const belly = frontOf(body, 2.1)
    const throat = Array.from({length: 19}, (_, i): [number, number] => {
      const y = -0.3 + i * 0.196
      // As wide as leaves its edge at an even height up the side, and narrowing to nothing towards the tail.
      const high = belly(0, y) * (0.4 + 0.6 * Math.max(0, 1 - i / 5) ** 2)
      let [w, step] = [0, 0.5]
      for (; step > 0.001; step /= 2) if (belly(w + step, y) > high) w += step
      return [y, w]
    })
    const under = (rows: [number, number, number][], lift: number, thick: number) => lie(drape(belly, rows, lift, thick).rotateY(PI))
    k.add(under(throat.map(([y, w]) => [y, -w, w]), 0.05, 0.05), '#b5d8dc', 0, 0, 0, {...o, line: 0.6})
    for (let i = -4; i <= 4; i++) {
      k.add(under(throat.filter((_, n) => n > 2 && n < 17 && n % 3 === 0).map(([y, w]) => [y, (i / 5) * w - 0.011, (i / 5) * w + 0.011]), 0.062, 0.02), '#5f92ac', 0, 0, 0, {...o, outline: false})
    }
    for (const side of [-1, 1]) {
      blob(k, skin, [-0.7, -0.75, side * 0.95], [0.95, 0.09, 0.3], {...o, rz: 0.55, rx: side * 0.35, ry: side * 0.3})
      blob(k, '#0c2233', [-2.25, 0.06, side * 0.73], [0.075, 0.075, 0.05], {...o, line: 0.4})
    }
    blob(k, skin, [1.15, 0.62, 0], [0.34, 0.2, 0.06], {...o, rz: -0.5})
  }, g)
  const tail = group(k, 2.1, 0, 0, 0, g)
  k.batch(() => {
    k.add(lie(loft([[-1.5, 0.06, 0.1], [-0.8, 0.12, 0.17], [0.3, 0.22, 0.24]], {power: 2, seg: 18})), skin, 0, 0, 0, {parent: tail, cast: false})
    for (const side of [-1, 1]) blob(k, skin, [1.6, 0.03, side * 0.52], [0.34, 0.06, 0.66], {parent: tail, cast: false, ry: side * -0.5})
  }, tail)
  k.tick(time => {
    g.position.x = 7.1 - Math.sin(time * 0.045) * 1.2
    g.position.y = 4.2 + Math.sin(time * 0.3) * 0.18
    tail.rotation.z = Math.sin(time * 0.8) * 0.2
  })
}

/** A jellyfish that pulses and drifts. Its bell gives off a little light of its own. */
const jelly = (k: Kit, parent: THREE.Object3D, at: Vec, s: number, c: Col, power: number, drift = 0.18) => {
  const g = group(k, ...at, 0, parent)
  g.scale.setScalar(s)
  const skin = k.mat(c, {emissive: c, power})
  const pale = k.mat(tint(c, 0.5), {emissive: tint(c, 0.5), power: power * 1.3})
  const bell = group(k, 0, 0, 0, 0, g)
  k.batch(() => {
    const o = {parent: bell, cast: false, line: 0.5}
    k.add(loft([[-0.02, 0.2, 0.2], [0.03, 0.225, 0.225], [0.13, 0.19, 0.19], [0.2, 0.1, 0.1], [0.225, 0.02, 0.02]], {power: 2, seg: 20}), skin, 0, 0, 0, o)
    for (let i = 0; i < 10; i++) blob(k, pale, [Math.cos((i / 10) * PI * 2) * 0.205, 0, Math.sin((i / 10) * PI * 2) * 0.205], [0.036, 0.03, 0.036], {...o, line: 0.4})
  }, bell)
  k.batch(() => {
    const o = {parent: g, cast: false, line: 0.35}
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const r = i % 3 ? 0.14 : 0.05
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      const long = i % 3 ? 0.42 + (i % 4) * 0.06 : 0.34
      const swing = i % 2 ? 0.05 : -0.05
      k.add(tube([[x, 0, z], [x + swing, -long * 0.33, z], [x - swing, -long * 0.66, z], [x + swing * 0.6, -long, z]], i % 3 ? [0.011, 0.01, 0.008, 0.005] : [0.03, 0.032, 0.024, 0.01], 5, 3), skin, 0, 0, 0, o)
    }
  }, g)
  k.tick(time => {
    const beat = Math.sin(time * 1.5 + at[0] * 2)
    bell.scale.set(1 + beat * 0.07, 1 - beat * 0.09, 1 + beat * 0.07)
    g.position.y = at[1] + Math.sin(time * 0.5 + at[0]) * drift
    g.rotation.z = Math.sin(time * 0.4 + at[0]) * 0.09
  })
}

/** The bow of a wooden ship, lying where it sank. */
const wreck = (k: Kit) => {
  const g = group(k, -9.2, -0.3, -11.5, 0.5)
  g.rotation.z = 0.2
  const [hull, dark, pale] = ['#5d6470', '#33434f', '#87909a']
  const o = {parent: g, cast: false}
  const lie = (shape: THREE.BufferGeometry) => shape.rotateX(PI / 2).rotateY(PI / 2)
  k.batch(() => {
    k.add(lie(loft([[-3.4, 1.05, 1.0, 0], [-1.5, 1.25, 1.2, 0], [0.8, 1.1, 1.15, -0.06], [2.3, 0.62, 0.95, -0.25], [3.2, 0.1, 0.6, -0.55]], {power: 2.6, seg: 24})), hull, 0, 0.9, 0, o)
    // Strakes along the side, and a rail.
    for (const [y, out] of [[0.35, 1.13], [0.8, 1.24], [1.25, 1.22], [1.7, 1.06]]) {
      k.add(tube([[-3.4, y, out - 0.18], [-1.5, y, out], [0.8, y, out - 0.12], [2.2, y + 0.12, out * 0.58]], [0.045, 0.05, 0.05, 0.035], 6, 6), y > 1.5 ? pale : dark, 0, 0, 0, {...o, line: 0.6})
    }
    // Holes, one with the ribs showing.
    for (const [x, y, w] of [[-1.7, 1.0, 0.42], [0.15, 1.15, 0.3], [1.1, 0.75, 0.24]]) {
      blob(k, '#16283a', [x, y, 1.12 - Math.max(0, x) * 0.13], [w, w * 0.72, 0.13], {...o, line: 0.8})
      for (const s of [-0.4, 0.3]) k.limb([x + s * w, y - w * 0.7, 1.24 - Math.max(0, x) * 0.13], [x + s * w * 1.2, y + w * 0.7, 1.22 - Math.max(0, x) * 0.13], 0.035, pale, {...o, line: 0.5})
    }
    // Masts, a yard with rags of sail, the crow's nest and the bowsprit.
    k.limb([-0.6, 1.7, 0], [-0.9, 6.1, 0], 0.11, hull, o)
    k.limb([-2.4, 4.4, 0.1], [0.9, 4.75, 0.1], 0.06, dark, o)
    k.cyl(0.42, 0.32, 0.4, pale, -0.84, 5.3, 0, {...o, seg: 12})
    k.limb([2.2, 2.0, 0], [4.7, 3.3, 0], 0.08, hull, o)
    k.limb([-2.9, 1.7, 0], [-3.3, 3.4, 0], 0.1, hull, o)
    for (const [x, w, h] of [[-1.7, 0.75, 1.5], [0.15, 0.95, 1.05]]) {
      k.add(drape((px, py) => Math.sin(px * 5 + py * 2) * 0.09, [[-h, -w * 0.12, w * 0.1], [-h * 0.6, -w * 0.45, w * 0.25], [-h * 0.3, -w * 0.4, w * 0.5], [0, -w * 0.5, w * 0.5]], 0, 0.02), '#a9c8c8', x, 4.5, 0.16, o)
    }
    for (const x of [-2.6, 1.9]) k.limb([-0.88, 5.6, 0], [x, 1.8, 0.7], 0.018, dark, {...o, outline: false})
  })
}

/** Rings of light with a glint: bubbles. */
const bubblePicture = () => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  c.strokeStyle = '#ffffff'
  c.lineWidth = 5
  c.beginPath()
  c.arc(32, 32, 26, 0, PI * 2)
  c.stroke()
  c.globalAlpha = 0.22
  c.fillStyle = '#ffffff'
  c.fill()
  c.globalAlpha = 1
  c.lineWidth = 7
  c.lineCap = 'round'
  c.beginPath()
  c.arc(32, 32, 16, PI * 1.05, PI * 1.45)
  c.stroke()
  return new THREE.CanvasTexture(canvas)
}

// --- The dome and its deck ------------------------------------------------------------

const TURN = PI / 5

const dome = (k: Kit) => {
  const ribs = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(i => i * TURN)
  const crown = 1.38
  k.batch(() => {
    // The sill: a riveted copper kerb with a brass cap.
    const edge = oval(MID, R, R, 90)
    k.add(sweep(edge, [[0.12, 0], [0.12, 0.36], [-0.14, 0.36], [-0.14, 0]], {closed: true, hard: true}), COPPER, 0, 0, 0)
    k.add(sweep(edge, [[0.16, 0.36], [0.16, 0.43], [-0.2, 0.43], [-0.2, 0.36]], {closed: true, hard: true}), BRASS, 0, 0, 0, {cast: false})
    k.add(sweep(edge, [[-0.12, 0.012], [-0.12, 0.07], [-0.19, 0.07], [-0.19, 0.012]], {closed: true, hard: true}), BRASS, 0, 0, 0, {cast: false, line: 0.6})
    for (let i = -30; i <= 30; i++) {
      const [x, , z] = onDome(i * 0.06, 0, R - 0.145)
      knob(k, 0.02, BRASS, x, 0.27, z, {cast: false, line: 0.35})
    }
    // The ribs. None stands straight behind the dealer, and there are none behind the player,
    // where nobody could see them and their shadows would fall across the cards.
    for (const turn of ribs) {
      k.add(new THREE.TorusGeometry(R, 0.085, 8, 36, crown), COPPER, 0, 0, MID, {ry: PI / 2 - turn})
      k.add(new THREE.TorusGeometry(R - 0.085, 0.03, 6, 36, crown), BRASS, 0, 0, MID, {ry: PI / 2 - turn, cast: false, line: 0.5})
      const foot = group(k, ...onDome(turn, 0, R - 0.03), -turn)
      k.rbox(0.36, 0.5, 0.4, COPPER, 0, 0.25, 0, {parent: foot})
      k.rbox(0.42, 0.08, 0.46, BRASS, 0, 0.5, 0, {parent: foot, cast: false})
      for (const x of [-0.11, 0.11]) for (const y of [0.12, 0.36]) knob(k, 0.022, BRASS, x, y, 0.2, {parent: foot, cast: false, line: 0.4})
      // Collars with bolts where the rings cross.
      for (const rise of [0.6, 1.05]) {
        const joint = group(k, ...onDome(turn, rise), -turn)
        joint.rotation.order = 'YXZ'
        joint.rotation.x = rise
        k.rbox(0.34, 0.3, 0.24, BRASS, 0, 0, 0, {parent: joint, cast: false})
        for (const x of [-0.1, 0.1]) for (const y of [-0.08, 0.08]) knob(k, 0.022, COPPER, x, y, 0.12, {parent: joint, cast: false, line: 0.4})
      }
      // A bulkhead lamp on each rib.
      const lamp = group(k, ...onDome(turn, 0.36, R - 0.12), -turn)
      k.cyl(0.1, 0.12, 0.06, BRASS, 0, 0, 0, {parent: lamp, rx: PI / 2, cast: false, line: 0.6})
      blob(k, k.glow('#ffb055', 1.7), [0, 0, 0.04], [0.075, 0.075, 0.07], {parent: lamp, outline: false, cast: false})
    }
    // Rings round the dome. The upper ones throw no shadow, since theirs would land on the dealer.
    for (const [rise, r, cast] of [[0.6, 0.065, true], [1.05, 0.06, false], [crown, 0.13, false]] as const) {
      const [, y, z] = onDome(0, rise)
      k.add(new THREE.TorusGeometry(MID - z, r, 8, 60), COPPER, 0, y, MID, {rx: PI / 2, cast})
    }
    for (let i = 0; i < 8; i++) k.limb([0, R, MID], [Math.cos(i * PI / 4) * 1.05, R - 0.1, MID + Math.sin(i * PI / 4) * 1.05], 0.03, BRASS, {cast: false})
    k.ball(0.2, BRASS, 0, R - 0.06, MID, {cast: false})

    // Slanting glints, which is all one sees of clean glass.
    const glint = new THREE.MeshBasicMaterial({color: '#bff4f6', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false})
    const pane = (turn: number, wide: number, low: number, high: number, lean: number) => {
      const positions: number[] = []
      const index: number[] = []
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        const rise = low + (high - low) * t
        for (const side of [0, 1]) positions.push(...onDome(turn + lean * t + side * wide, rise, R - 0.02))
        if (i < 8) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setIndex(index)
      geometry.computeVertexNormals()
      k.add(geometry, glint, 0, 0, 0, {outline: false, cast: false})
    }
    for (const i of [-2, -1, 1, 2]) {
      pane(i * TURN - 0.2, 0.1, 0.12, 0.54, 0.17)
      pane(i * TURN - 0.06, 0.035, 0.12, 0.54, 0.17)
      pane(i * TURN + 0.02, 0.09, 0.67, 1.0, 0.1)
    }
    pane(-0.24, 0.05, 0.67, 1.0, 0.1)
  })
}

/** A round deck of sea-green tiles, set in rings with brass between them. */
const deck = (k: Kit) => {
  const flat = {rx: -PI / 2, outline: false, cast: false}
  const tiles: Col[] = ['#3d7a86', '#356c7b', '#478891']
  k.batch(() => {
    k.add(new THREE.CircleGeometry(R - 0.05, 72), '#1c4456', 0, 0.002, MID, flat)
    const rings = [0.5, 1.55, 2.45, 3.3, 4.1, 4.85, 5.42]
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const [inner, outer] = [rings[ring] + 0.035, rings[ring + 1] - 0.035]
      const count = [12, 20, 28, 36, 44, 52][ring]
      const gap = 0.012 / inner
      const step = (PI * 2) / count
      for (let i = 0; i < count; i++) {
        k.add(new THREE.RingGeometry(inner, outer, 3, 1, i * step + gap, step - gap * 2), tiles[(i + ring + (i % 5 === 0 ? 1 : 0)) % 3], 0, 0.006, MID, flat)
      }
      k.add(new THREE.RingGeometry(outer + 0.017, outer + 0.053, 72), BRASS, 0, 0.007, MID, flat)
    }
    // Brass rays, with an inlaid star of eight points round the table.
    for (let i = 0; i < 20; i++) {
      const a = (i + 0.5) * (TURN / 2)
      k.box(0.03, 0.002, 2.9, BRASS, Math.sin(a) * 3.95, 0.008, MID - Math.cos(a) * 3.95, {ry: -a, outline: false, cast: false})
      for (const r of [3.3, 4.1, 4.85]) k.cyl(0.05, 0.05, 0.006, BRASS, Math.sin(a) * r, 0.01, MID - Math.cos(a) * r, {cast: false, line: 0.35, seg: 12})
    }
  })
}

// --- Fittings inside -------------------------------------------------------------------

/** A dial with a brass bezel, ticks and a needle, facing +z. */
const gauge = (k: Kit, parent: THREE.Object3D, at: Vec, r: number, needle: number, rx = 0) => {
  const g = group(k, ...at, 0, parent)
  g.rotation.x = rx
  const o = {parent: g, cast: false}
  k.cyl(r, r * 1.08, 0.05, BRASS, 0, 0, 0, {...o, rx: PI / 2, seg: 24, line: 0.6})
  k.cyl(r * 0.8, r * 0.8, 0.052, '#f6ecd2', 0, 0, 0.002, {...o, rx: PI / 2, seg: 24, outline: false})
  for (let i = 0; i < 7; i++) {
    const a = -2.1 + i * 0.7
    k.box(r * 0.07, r * 0.2, 0.004, i > 4 ? '#e2504a' : '#1c3a48', Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62, 0.029, {...o, rz: -a, outline: false})
  }
  k.box(r * 0.09, r * 0.66, 0.006, '#e2504a', Math.sin(needle) * r * 0.24, Math.cos(needle) * r * 0.24, 0.033, {...o, rz: -needle, outline: false})
  k.cyl(r * 0.12, r * 0.12, 0.02, '#1c3a48', 0, 0, 0.032, {...o, rx: PI / 2, seg: 10, outline: false})
}

/** A hand wheel, facing +z. */
const wheel = (k: Kit, parent: THREE.Object3D, at: Vec, r: number, c: Col) => {
  const o = {parent, cast: false, line: 0.6}
  const [x, y, z] = at
  k.add(new THREE.TorusGeometry(r, r * 0.13, 8, 26), c, x, y, z, o)
  for (let i = 0; i < 3; i++) k.box(r * 2, r * 0.13, r * 0.12, c, x, y, z, {...o, rz: (i / 3) * PI + 0.3, line: 0.4})
  k.cyl(r * 0.24, r * 0.24, 0.06, BRASS, x, y, z, {...o, rx: PI / 2, seg: 14})
}

/** The air pump: a cabinet of dials, valves and pipes that keeps the dome dry. */
const pump = (k: Kit) => {
  const g = group(k, -3.65, 0, -2.45, 0.78)
  const o = {parent: g}
  const small = {...o, cast: false, line: 0.6}
  const iron = '#2f6674'
  k.rbox(1.6, 0.12, 0.66, WOOD, 0, 0.075, 0, o)
  k.rbox(1.5, 0.72, 0.56, iron, 0, 0.49, 0, o)
  for (const x of [-0.5, 0, 0.5]) {
    k.rbox(0.42, 0.5, 0.03, tint(iron, -0.35), x, 0.47, 0.28, small)
    for (const dx of [-0.17, 0.17]) for (const dy of [-0.2, 0.2]) knob(k, 0.014, BRASS, x + dx, 0.47 + dy, 0.298, {...small, line: 0.3})
  }
  // Three louvres, a hatch window and a wheel, one to a panel.
  for (let i = 0; i < 4; i++) k.box(0.28, 0.025, 0.03, BRASS, -0.5, 0.34 + i * 0.085, 0.305, {...small, line: 0.4, rx: 0.4})
  k.cyl(0.13, 0.13, 0.04, BRASS, 0, 0.47, 0.3, {...small, rx: PI / 2, seg: 24})
  k.cyl(0.095, 0.095, 0.045, k.glow('#ff9a4a', 1.15), 0, 0.47, 0.302, {...o, rx: PI / 2, seg: 24, outline: false, cast: false})
  for (const x of [-0.04, 0.04]) k.box(0.016, 0.2, 0.02, WOOD, x, 0.47, 0.33, {...o, outline: false, cast: false})
  wheel(k, g, [0.5, 0.47, 0.35], 0.13, '#e2504a')
  // The sloping desk with its dials, levers and lamps.
  k.rbox(1.62, 0.07, 0.68, BRASS, 0, 0.88, 0, o)
  const desk = group(k, 0, 1.08, -0.1, 0, g)
  desk.rotation.x = -0.38
  k.rbox(1.44, 0.44, 0.12, iron, 0, 0, 0, {parent: desk})
  k.rbox(1.52, 0.05, 0.16, BRASS, 0, 0.23, 0, {parent: desk, cast: false, line: 0.7})
  gauge(k, desk, [-0.47, 0, 0.07], 0.165, -0.9)
  gauge(k, desk, [0, 0.01, 0.07], 0.185, 0.5)
  gauge(k, desk, [0.47, 0, 0.07], 0.165, 1.2)
  ;['#7ff5d0', '#ffcf5a', '#ff6a5a'].forEach((c, i) => k.ball(0.022, k.glow(c, 1.6), -0.24 + i * 0.012, 0.14 - i * 0.14, 0.07, {parent: desk, outline: false, cast: false}))
  for (const [x, lean] of [[-0.62, 0.5], [-0.5, 0.2], [0.62, 0.45]]) {
    k.limb([x, 0.9, 0.24], [x, 0.9 + Math.cos(lean) * 0.19, 0.24 + Math.sin(lean) * 0.12], 0.012, BRASS, {...small, line: 0.4})
    knob(k, 0.028, '#e2504a', x, 0.92 + Math.cos(lean) * 0.19, 0.24 + Math.sin(lean) * 0.12, {...small, line: 0.5})
  }
  // Pipes up the back and away to the wall, with flanges.
  const pipe = (points: Vec[], r: number, c: Col) => {
    k.add(tube(points, points.map(() => r), 12, 7), c, 0, 0, 0, o)
    for (const [x, y, z] of [points[1], points[points.length - 2]]) k.cyl(r * 1.45, r * 1.45, 0.06, BRASS, x, y, z, {...small, seg: 16})
  }
  pipe([[-0.55, 0.5, -0.36], [-0.55, 1.2, -0.36], [-0.58, 1.75, -0.4], [-0.8, 1.98, -0.7], [-1.0, 2.0, -1.3], [-1.05, 1.6, -1.9], [-1.05, 0.2, -1.95]], 0.065, COPPER)
  pipe([[0.5, 0.5, -0.36], [0.5, 1.1, -0.36], [0.5, 1.45, -0.4], [0.62, 1.6, -0.75], [0.7, 1.4, -1.5], [0.7, 0.2, -1.65]], 0.05, COPPER)
  k.cyl(0.2, 0.2, 0.62, BRASS, 0, 1.4, -0.4, {...o, seg: 22})
  blob(k, BRASS, [0, 1.71, -0.4], [0.2, 0.13, 0.2], o)
  for (const y of [1.2, 1.6]) k.add(new THREE.TorusGeometry(0.2, 0.018, 6, 24), COPPER, 0, y, -0.4, {...small, rx: PI / 2})
  k.ball(0.04, '#e2504a', 0, 1.87, -0.4, small)
}

/** A spare diving helmet, like the dealer's own. */
const helmet = (k: Kit, parent: THREE.Object3D, x: number, y: number, z: number, ry: number, c: Col) => {
  const g = group(k, x, y, z, ry, parent)
  const o = {parent: g, cast: false, line: 0.7}
  k.add(loft([[0, 0.17, 0.15], [0.05, 0.16, 0.145], [0.08, 0.125, 0.125], [0.2, 0.16, 0.16], [0.3, 0.13, 0.13], [0.36, 0.03, 0.03]], {power: 2, seg: 24}), c, 0, 0, 0, {...o, cast: true})
  k.cyl(0.085, 0.092, 0.04, tint(c, -0.4), 0, 0.205, 0.145, {...o, rx: PI / 2, seg: 22})
  k.cyl(0.066, 0.066, 0.044, '#1d4a5c', 0, 0.205, 0.146, {parent: g, rx: PI / 2, seg: 22, outline: false, cast: false})
  k.limb([-0.03, 0.2, 0.17], [0.01, 0.245, 0.17], 0.006, '#d8f6f8', {parent: g, outline: false, cast: false})
  for (const s of [-1, 1]) k.cyl(0.045, 0.05, 0.03, tint(c, -0.4), s * 0.152, 0.2, 0, {...o, rz: s * -PI / 2, seg: 16})
}

/** A rack of spare gear: helmets on a shelf, air bottles below, a coil of hose and a lamp. */
const gear = (k: Kit) => {
  const g = group(k, 4.05, 0, -0.2, -1.22)
  const o = {parent: g}
  const small = {...o, cast: false, line: 0.6}
  for (const x of [-0.82, 0.82]) {
    k.rbox(0.08, 1.95, 0.08, COPPER, x, 0.99, -0.16, o)
    k.rbox(0.08, 1.1, 0.08, COPPER, x, 0.56, 0.2, o)
    knob(k, 0.06, BRASS, x, 2.0, -0.16, small)
    k.rbox(0.13, 0.05, 0.5, WOOD, x, 0.04, 0.02, small)
  }
  k.rbox(1.74, 0.06, 0.48, WOOD, 0, 1.1, 0.02, o)
  k.rbox(1.74, 0.05, 0.05, BRASS, 0, 1.15, 0.25, small)
  k.rbox(1.74, 0.06, 0.48, WOOD, 0, 0.16, 0.02, o)
  k.rbox(1.72, 0.09, 0.06, COPPER, 0, 1.82, -0.16, o)
  helmet(k, g, -0.5, 1.13, 0.02, 0.25, BRASS)
  helmet(k, g, 0.02, 1.13, 0.02, 0, COPPER)
  helmet(k, g, 0.53, 1.13, 0.02, -0.3, BRASS)
  ;['#f2c04e', '#e2604a', '#f2c04e'].forEach((c, i) => {
    const x = -0.56 + i * 0.36
    k.cyl(0.13, 0.13, 0.56, c, x, 0.49, 0.03, {...o, seg: 20})
    blob(k, c, [x, 0.77, 0.03], [0.13, 0.1, 0.13], {...o, line: 0.7})
    k.cyl(0.035, 0.045, 0.1, BRASS, x, 0.89, 0.03, {...small, seg: 12})
    k.rbox(0.12, 0.03, 0.03, BRASS, x, 0.95, 0.03, small)
    k.cyl(0.135, 0.135, 0.05, '#f6ecd2', x, 0.6, 0.03, {...small, seg: 20, line: 0.4})
  })
  // A bar holds the bottles in. It stops at a post, so that the boots beside them stand in the open.
  k.rbox(1.12, 0.045, 0.03, WOOD, -0.25, 0.42, 0.21, small)
  k.rbox(0.05, 0.9, 0.05, COPPER, 0.33, 0.63, 0.21, small)
  // The hose, coiled on a peg, and lead-soled boots below it.
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.17 + (i % 2) * 0.022, 0.024, 8, 28), '#e2604a', 0.6, 0.72, -0.02 + i * 0.045, {...small, line: 0.5})
  for (const x of [0.5, 0.7]) {
    k.rbox(0.13, 0.04, 0.29, '#8fa3ae', x, 0.212, 0.1, small)
    blob(k, '#8a4a30', [x, 0.245, 0.13], [0.06, 0.06, 0.115], small)
    blob(k, BRASS, [x, 0.243, 0.2], [0.055, 0.045, 0.055], {...small, line: 0.4})
    k.cyl(0.062, 0.058, 0.2, '#8a4a30', x, 0.345, 0.045, {...small, seg: 14})
    k.add(new THREE.TorusGeometry(0.062, 0.014, 6, 16), '#f6ecd2', x, 0.445, 0.045, {...small, rx: PI / 2, line: 0.4})
    k.cyl(0.049, 0.049, 0.006, '#2a1a18', x, 0.448, 0.045, {...o, seg: 14, outline: false, cast: false})
  }
  gauge(k, g, [-0.5, 1.82, -0.12], 0.13, 0.3)
  gauge(k, g, [0.0, 1.82, -0.12], 0.13, -0.7)
}

/** A brass telescope on three legs, turned to the open sea, with a sea chest and a stool beside it. */
const lookout = (k: Kit) => {
  const g = group(k, -4.1, 0, -0.25, 1.2)
  const o = {parent: g}
  const small = {...o, cast: false, line: 0.6}
  for (const [x, z] of [[-0.36, 0.22], [0.36, 0.22], [0, -0.42]]) {
    k.limb([x, 0.03, z], [x * 0.12, 1.16, z * 0.12], 0.026, WOOD, o)
    k.cyl(0.03, 0.04, 0.05, BRASS, x, 0.037, z, {...small, seg: 10})
    k.limb([x * 0.55, 0.52, z * 0.55], [0, 0.52, 0], 0.012, BRASS, {...small, line: 0.4})
  }
  k.cyl(0.075, 0.09, 0.12, BRASS, 0, 1.2, 0, {...o, seg: 18})
  // The barrel, seen from the side: wide at the sea end, drawn out thin at the eye.
  const barrel = group(k, 0, 1.36, 0, 0.35, g)
  barrel.rotation.z = -0.2
  const b = {parent: barrel, rz: PI / 2, seg: 22}
  k.cyl(0.085, 0.085, 0.62, COPPER, -0.32, 0, 0, b)
  k.cyl(0.062, 0.062, 0.4, BRASS, 0.18, 0, 0, b)
  k.cyl(0.042, 0.042, 0.3, BRASS, 0.5, 0, 0, {...b, line: 0.7})
  for (const [x, r] of [[-0.64, 0.105], [-0.02, 0.098], [0.37, 0.074], [0.65, 0.058]]) k.cyl(r, r, 0.045, BRASS, x, 0, 0, {...b, cast: false, line: 0.6})
  k.cyl(0.088, 0.088, 0.05, k.glow('#5fdcea', 0.7), -0.645, 0, 0, {...b, outline: false, cast: false})
  wheel(k, barrel, [0.1, -0.03, 0.09], 0.05, '#e2504a')
  // The chest, its lid open on a heap of shells and charts.
  const chest = group(k, 1.15, 0, 0.12, -0.3, g)
  const c = {parent: chest}
  k.rbox(0.86, 0.38, 0.5, WOOD, 0, 0.21, 0, c)
  for (const y of [0.13, 0.25]) k.box(0.84, 0.012, 0.51, tint(WOOD, -0.6), 0, y, 0, {...c, outline: false, cast: false})
  for (const x of [-0.34, 0, 0.34]) k.rbox(0.06, 0.4, 0.52, BRASS, x, 0.21, 0, {...c, cast: false, line: 0.5})
  k.rbox(0.13, 0.14, 0.04, BRASS, 0, 0.33, 0.27, {...c, cast: false, line: 0.5})
  const lid = group(k, 0, 0.4, -0.25, 0, chest)
  lid.rotation.x = -1.2
  k.add(new THREE.CylinderGeometry(0.25, 0.25, 0.86, 16, 1, false, 0, PI), WOOD, 0, 0, 0.25, {parent: lid, rz: PI / 2, rx: 0})
  for (const x of [-0.34, 0, 0.34]) k.add(new THREE.CylinderGeometry(0.262, 0.262, 0.06, 16, 1, false, 0, PI), BRASS, x, 0, 0.25, {parent: lid, rz: PI / 2, cast: false, line: 0.5})
  k.box(0.78, 0.012, 0.42, '#b8455a', 0, -0.012, 0.25, {parent: lid, cast: false, line: 0.4})
  const heap: [number, number, number, Col][] = [[-0.26, 0.09, 0.02, '#f7b8a4'], [-0.08, 0.11, -0.06, '#f2c04e'], [0.13, 0.1, 0.05, '#fbf0dc'], [0.29, 0.085, -0.04, '#a868cc'], [0.02, 0.08, 0.12, '#f2667a']]
  for (const [x, r, z, color] of heap) {
    blob(k, color, [x, 0.42, z], [r, r * 0.8, r], {...c, cast: false, line: 0.6})
    for (let i = -1; i <= 1; i++) k.add(new THREE.TorusGeometry(r * 0.9, 0.006, 5, 14), tint(color, -0.4), x + i * r * 0.35, 0.42, z, {...c, ry: PI / 2 + i * 0.4, outline: false, cast: false}).scale.setScalar(1 - Math.abs(i) * 0.1)
  }
  for (const [x, lean, color] of [[-0.32, -0.12, '#e8d2a4'], [-0.2, -0.3, '#d8b47c']] as const) k.cyl(0.03, 0.03, 0.5, color, x + lean * 0.2, 0.6, -0.12, {...c, rz: -lean, seg: 12, cast: false, line: 0.6})
}

/** The way out: a round hatch in an iron collar set into the glass. */
const airlock = (k: Kit) => {
  const turn = 2 * TURN
  const g = group(k, ...onDome(turn, 0, R - 0.25), -turn)
  const o = {parent: g}
  const small = {...o, cast: false, line: 0.6}
  const iron = '#2f6674'
  const y = 1.18
  k.cyl(1.16, 1.16, 1.5, iron, 0, y, -0.7, {...o, rx: PI / 2, seg: 40})
  for (const z of [-1.3, -0.75, -0.25]) k.add(new THREE.TorusGeometry(1.17, 0.06, 8, 44), COPPER, 0, y, z, {...o, cast: false})
  k.add(new THREE.TorusGeometry(1.06, 0.13, 10, 48), BRASS, 0, y, 0.08, o)
  for (let i = 0; i < 16; i++) knob(k, 0.035, COPPER, Math.cos((i / 16) * PI * 2) * 1.07, y + Math.sin((i / 16) * PI * 2) * 1.07, 0.2, {...small, line: 0.5})
  k.cyl(0.9, 0.94, 0.12, COPPER, 0, y, 0.1, {...o, rx: PI / 2, seg: 40})
  k.add(new THREE.TorusGeometry(0.76, 0.03, 8, 40), BRASS, 0, y, 0.165, small)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6
    k.rbox(0.3, 0.09, 0.07, BRASS, Math.cos(a) * 0.78, y + Math.sin(a) * 0.78, 0.18, {...small, rz: a})
  }
  k.cyl(0.24, 0.26, 0.05, BRASS, 0, y + 0.38, 0.17, {...small, rx: PI / 2, seg: 28})
  k.cyl(0.18, 0.18, 0.054, k.glow('#4fd0e0', 0.8), 0, y + 0.38, 0.172, {...o, rx: PI / 2, seg: 28, outline: false, cast: false})
  wheel(k, g, [0, y - 0.18, 0.28], 0.25, '#e2504a')
  // Two steps up to it, and a lamp over the top.
  k.box(1.5, 0.13, 0.62, WOOD, 0, 0.08, 0.5, {...o, line: 0.7})
  k.box(1.3, 0.12, 0.34, WOOD, 0, 0.2, 0.38, {...o, line: 0.7})
  k.rbox(0.36, 0.14, 0.16, BRASS, 0, y + 1.225, 0.12, small)
  k.ball(0.07, k.glow('#7ff5d0', 1.7), 0, y + 1.235, 0.21, {...o, outline: false, cast: false})
}

/** A tall glass of sea water on a turned stand, with a live jellyfish for a lamp. */
const jellyLamp = (k: Kit, x: number, z: number, c: Col) => {
  k.batch(() => {
    k.add(loft([[0.014, 0.33, 0.33], [0.07, 0.33, 0.33], [0.1, 0.24, 0.24], [0.3, 0.13, 0.13], [0.52, 0.16, 0.16], [0.68, 0.31, 0.31], [0.74, 0.33, 0.33]], {power: 2, seg: 30}), COPPER, x, 0, z)
    for (const [y, r] of [[0.08, 0.335], [0.3, 0.15], [0.74, 0.335]]) k.add(new THREE.TorusGeometry(r, 0.024, 8, 32), BRASS, x, y, z, {rx: PI / 2, cast: false, line: 0.6})
    // The water, drawn as the far wall of the glass, so that the jellyfish floats in front of it.
    const water = k.glow('#1f93ac', 0.62)
    water.side = THREE.BackSide
    k.add(new THREE.CylinderGeometry(0.29, 0.29, 1.0, 30, 1, true), water, x, 1.25, z, {outline: false, cast: false})
    k.cyl(0.29, 0.29, 0.02, '#d9c79a', x, 0.765, z, {outline: false, cast: false, seg: 30})
    for (let i = 0; i < 5; i++) boulder(k, x + Math.cos(i * 1.3) * 0.16, 0.8, z + Math.sin(i * 1.3) * 0.16, 0.05 + (i % 2) * 0.02, i)
    k.add(loft([[1.74, 0.33, 0.33], [1.8, 0.33, 0.33], [1.88, 0.2, 0.2], [1.93, 0.07, 0.07], [1.97, 0.05, 0.05]], {power: 2, seg: 30}), BRASS, x, 0, z)
    k.add(new THREE.TorusGeometry(0.05, 0.014, 6, 18), BRASS, x, 2.02, z, {cast: false, line: 0.5})
    for (let i = 0; i < 4; i++) {
      const a = i * (PI / 2) + PI / 4
      k.cyl(0.014, 0.014, 1.0, BRASS, x + Math.cos(a) * 0.31, 1.25, z + Math.sin(a) * 0.31, {seg: 8, line: 0.5})
    }
    const shine = new THREE.MeshBasicMaterial({color: '#d8fbff', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false})
    for (const [start, wide] of [[-0.62, 0.2], [-0.32, 0.07]]) k.add(new THREE.CylinderGeometry(0.3, 0.3, 0.84, 6, 1, true, start, wide), shine, x, 1.25, z, {outline: false, cast: false})
  })
  jelly(k, k.root, [x, 1.36, z], 0.86, c, 0.32, 0.07)
  // Its light, a clear pool on the deck and the kerb round the stand, and a faint wash beyond.
  // The lamp stands on the far side of the glass, to reach the kerb and keep its edge off the dealer.
  k.point(tint(c, 0.3), 4, x * 1.16, 0.7, z - 0.35, 2.2, {step: true})
  k.point(c, 1.6, x, 1.1, z + 0.65, 4.5)
}

// --- On the dealer and the table ----------------------------------------------------------

const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  const chest = chestOf(k.def.dealer)
  const [plate, lead] = [k.def.dealer.shell!, '#6b7f8c']
  k.batch(() => {
    const o = {parent: body, cast: false, line: 0.5}
    // The bolted breastplate, which takes the place of a collar and lapels.
    k.add(drape(chest, [[1.13, -0.085, 0.085], [1.165, -0.15, 0.15], [1.25, -0.178, 0.178], [1.36, -0.165, 0.165]], 0.036, 0.03), plate, 0, 0, 0, {...o, line: 0.7})
    for (const [x, y] of [[-0.15, 1.25], [-0.13, 1.18], [0.15, 1.25], [0.13, 1.18], [-0.06, 1.15], [0.06, 1.15]]) knob(k, 0.012, tint(plate, -0.45), x, y, chest(x, y) + 0.038, {...o, line: 0.3})
    // The gauge leans back with the plate and stands clear of it, on a dark ring that closes its outline.
    const lean = Math.atan2(chest(0, 1.29) - chest(0, 1.18), 0.11)
    k.cyl(0.07, 0.07, 0.02, tint(plate, -0.55), 0, 1.235, chest(0, 1.235) + 0.044, {...o, rx: PI / 2 + lean, seg: 28, line: 0.4})
    gauge(k, body, [0, 1.235, chest(0, 1.235) + 0.066], 0.054, 0.6, lean)
    // A dark clasp on each shoulder, over the place where the breastplate meets the helmet's collar.
    for (const side of [-1, 1]) {
      const clasp = group(k, side * 0.186, 1.334, 0.117, side * 0.5, body)
      k.rbox(0.096, 0.086, 0.052, tint(plate, -0.4), 0, 0, 0, {...o, parent: clasp, line: 0.7})
      knob(k, 0.014, plate, 0, 0, 0.027, {...o, parent: clasp, line: 0.4})
    }
    // Lead weights on the belt.
    for (const x of [-0.135, -0.068, 0.088, 0.152]) k.rbox(0.054, 0.082, 0.034, lead, x, 0.928, chest(x, 0.95) + 0.034, {...o, ry: x * 1.6})
    // Air hoses, out from behind the helmet and round to the back of the belt.
    for (const side of [-1, 1]) {
      const path: Vec[] = [[side * 0.1, 1.44, -0.12], [side * 0.24, 1.56, -0.13], [side * 0.36, 1.46, -0.15], [side * 0.39, 1.25, -0.17], [side * 0.27, 1.02, -0.13]]
      k.add(tube(path, path.map(() => 0.026), 12, 8), '#2f6674', 0, 0, 0, {...o, line: 0.7})
      const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'centripetal')
      for (let i = 1; i < 12; i++) {
        const at = curve.getPoint(i / 12)
        const ring = k.add(new THREE.TorusGeometry(0.027, 0.0055, 6, 14), '#7fc4c8', at.x, at.y, at.z, {parent: body, cast: false, outline: false})
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangent(i / 12))
      }
      // Rope over the shoulder that holds the weights.
      const rope = [1.13, 1.05, 0.98].map((y): Vec => [side * (0.11 + (1.13 - y) * 0.15), y, chest(side * 0.13, y) + 0.02])
      k.add(tube(rope, [0.01, 0.01, 0.01], 8, 4), '#e6cf9a', 0, 0, 0, {...o, line: 0.35})
    }
  }, body)
  k.batch(() => {
    const o = {parent: head, cast: false, line: 0.5}
    // A lamp over the window, and a cage on each side window.
    k.cyl(0.036, 0.028, 0.06, COPPER, 0, 0.152, 0.145, {...o, rx: PI / 2 - 0.1, seg: 18})
    k.cyl(0.028, 0.028, 0.062, k.glow('#ffe2a8', 1.7), 0, 0.152, 0.147, {parent: head, rx: PI / 2 - 0.1, seg: 18, outline: false, cast: false})
    for (const side of [-1, 1]) for (const turn of [-1, 0, 1]) k.limb([side * 0.213, -0.035, turn * 0.022], [side * 0.213, 0.055, turn * 0.022], 0.0045, BRASS, {parent: head, outline: false, cast: false})
  }, head)
}

const dressTable = (k: Kit) => {
  const table = k.table!
  const edge = edgeOf('half')
  k.batch(() => {
    const o = {parent: table, cast: false}
    // Portholes let into the frame, between its blocks, and a rope slung under the rail.
    let run = 0
    let next = 0.18
    let twist = 0
    edge.forEach((p, i) => {
      const to = edge[(i + 1) % edge.length]
      const length = Math.hypot(to.x - p.x, to.z - p.z)
      const ry = Math.atan2(p.nx, p.nz)
      const on = (at: number, out: number): [number, number] => {
        const t = (at - run) / length
        return [p.x + (to.x - p.x) * t + p.nx * out, p.z + (to.z - p.z) * t + p.nz * out]
      }
      for (; next < run + length; next += 0.36) {
        const g = group(k, 0, 0.7, 0, ry, table)
        ;[g.position.x, g.position.z] = on(next, -0.036)
        const q = {...o, parent: g}
        k.cyl(0.045, 0.049, 0.03, BRASS, 0, 0, 0, {...q, rx: PI / 2, seg: 22, line: 0.5})
        k.cyl(0.032, 0.032, 0.033, k.glow('#5fdcea', 0.85), 0, 0, 0, {...q, rx: PI / 2, seg: 20, outline: false})
        k.limb([-0.014, 0.004, 0.018], [0.004, 0.018, 0.018], 0.0025, '#f0fdff', {...q, outline: false})
      }
      for (; twist < run + length; twist += 0.026) {
        const [x, z] = on(twist, -0.022)
        const strand = k.add(new THREE.CapsuleGeometry(0.0095, 0.032, 2, 6), '#cfa468', x, 0.655, z, {...o, line: 0.3})
        strand.rotation.set(0, ry, 1.0, 'YXZ')
      }
      run += length
    })
    // The ends of the card rest: an engraved panel with four flat rivets, thin enough to lie under a card.
    const slope = group(k, 0, TOP + REST.low + REST.near * Math.tan(REST.tilt), REST.z, 0, table)
    slope.rotation.x = REST.tilt
    const cut = {...o, parent: slope, outline: false}
    const dark = tint(BRASS, -0.5)
    for (const side of [-1, 1]) {
      const [near, far, mid] = [0.248, 0.336, 0.292]
      for (const x of [near, far]) k.box(0.0045, 0.002, 0.268, dark, side * x, 0, 0, cut)
      for (const z of [-0.134, 0.134]) k.box(far - near, 0.002, 0.0045, dark, side * mid, 0, z, cut)
      for (const x of [near + 0.017, far - 0.017]) for (const z of [-0.114, 0.114]) k.cyl(0.007, 0.007, 0.0024, dark, side * x, 0, z, {...cut, seg: 14})
    }
    // An open scallop with a pearl, by the player's right hand.
    const shell = group(k, 0.68, 0.803, 0.02, -0.35, table)
    const s = {parent: shell, line: 0.45}
    for (const up of [0, 1]) {
      const valve = group(k, 0, 0.012, -0.045, 0, shell)
      valve.rotation.x = up ? -1.05 : 0
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.25
        const long = 0.108 - Math.abs(i - 4) * 0.005
        blob(k, i % 2 ? '#f7b8a4' : '#f28f86', [Math.sin(a) * long * 0.55, up ? 0.004 : 0, Math.cos(a) * long * 0.55], [0.0165, 0.011, long * 0.56], {...s, parent: valve, ry: a, cast: up === 0})
      }
    }
    k.ball(0.021, '#fdf8ee', 0, 0.037, 0.005, {...s, line: 0.4})
    // A starfish on the rail.
    const star = group(k, -1.0, 0.836, 0.06, 0.4, table)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2
      k.add(tube([[0, 0.003, 0], [Math.sin(a) * 0.03, 0.002, Math.cos(a) * 0.03], [Math.sin(a) * 0.058, -0.003, Math.cos(a) * 0.058]], [0.016, 0.0125, 0.005], 8, 3), '#f2667a', 0, 0, 0, {parent: star, cast: false, line: 0.4})
    }
  }, table)
}

/** Waves in rows of scales across the felt. */
const paintFelt = (c: CanvasRenderingContext2D) => {
  c.lineWidth = 3.5
  c.strokeStyle = 'rgba(120, 214, 214, 0.2)'
  const w = 150
  for (let row = 0; row < 26; row++) {
    for (let i = -9; i <= 9; i++) {
      const x = (i + (row % 2) / 2) * w
      const y = -1050 + row * 62
      for (const r of [73, 50, 27]) {
        c.beginPath()
        c.arc(x, y, r, PI * 1.02, PI * 1.98)
        c.stroke()
      }
    }
  }
}

/** A diving helmet, drawn in a few strokes. */
const helmetArt = (c: CanvasRenderingContext2D) => {
  const ring = (x: number, y: number, r: number, fill = false) => {
    c.beginPath()
    c.arc(x, y, r, 0, PI * 2)
    if (fill) c.fill()
    else c.stroke()
  }
  c.beginPath()
  c.arc(0, -30, 118, PI * 0.82, PI * 2.18)
  c.stroke()
  ring(0, -26, 66)
  ring(0, -26, 48)
  for (let i = 0; i < 8; i++) ring(Math.cos((i / 8) * PI * 2) * 88, -26 + Math.sin((i / 8) * PI * 2) * 88, 7, true)
  for (const y of [48, 82]) {
    c.beginPath()
    c.moveTo(-104 - (y - 48) * 0.8, y)
    c.quadraticCurveTo(0, y + 34, 104 + (y - 48) * 0.8, y)
    c.stroke()
  }
  c.fillRect(-22, -176, 44, 24)
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(-120, side * 200)
    for (let i = 0; i < 4; i++) c.quadraticCurveTo(-90 + i * 60, side * 200 - 34, -60 + i * 60, side * 200)
    c.stroke()
  }
}

export const underseaDome: SceneDef = {
  ...base,
  name: 'Undersea Dome',
  mood: 'A glass dome on the sea floor. Blue light ripples down; everything drifts.',
  sky: ['#8fe6e4', WATER, '#0d4f74'],
  fog: [WATER, 0.056],
  // Close to white, so brass stays brass. The blue comes from the water, the deck and the shadows.
  hemi: ['#a4dcf4', '#4c7f98', 0.95],
  key: {color: '#eefcff', power: 1.95, pos: SUN, area: 9.2},
  exposure: 1.08,
  bloom: [0.35, 0.5, 1],
  floor: 0.2,
  outline: ['#062338', 0.011],
  table: {
    shape: 'half',
    felt: '#12687c',
    rim: BRASS,
    leg: COPPER,
    trim: '#7d3f28',
    line: '#c8f4f2',
    chips: ['#f2667a', '#2c9fb4', '#f2c04e', '#f4ecd8', '#1d4a66'],
    chipMark: '#fbf4e2',
    shoe: '#8a4a30',
    tray: '#8a4a30',
    studs: '#ffc27a',
    paint: paintFelt,
  },
  dealer: {
    head: 'diver',
    hat: 'none',
    skin: '#c9a27a',
    cloth: '#dc5a30',
    accent: WOOD,
    hair: '#111',
    eye: '#bff3ff',
    outfit: 'coat',
    // Yellower than the table's brass, to stand off the suit.
    shell: '#f0a44a',
    metal: '#ffd27a',
    gloves: '#8a4a30',
    shirt: '#f0dcb0',
  },
  cardBack: '#0f6478',
  cardArt: helmetArt,
  build: k => {
    farSea(k)
    sand(k)
    // One big batch, so that everything of one colour is one draw.
    k.batch(() => {
      deck(k)
      dome(k)
      jellyLamp(k, -2.2, -3.5, '#ff8f7e')
      jellyLamp(k, 2.2, -3.5, '#f58f4a')
      pump(k)
      gear(k)
      lookout(k)
      airlock(k)
      wreck(k)
      // The reef leaves the water straight behind the dealer's head clear.
      reef(k, -0.52, 7.7, 0.95, 0)
      reef(k, 0.47, 7.6, 0.95, 1)
      reef(k, -0.98, 7.9, 1.15, 2)
      reef(k, 0.85, 8.3, 1.1, 5)
      reef(k, -1.45, 7.6, 1.1, 4)
      reef(k, 1.62, 7.7, 1.15, 3)
      reef(k, -0.16, 10.5, 0.75, 8)
      // The far left, where the open sand would run to a bare horizon.
      reef(k, -1.72, 9, 1.2, 2)
      for (const [i, turn, far, size] of [[0, -1.6, 13, 2.5], [1, -1.74, 14.5, 3.3], [2, -1.9, 13, 2.7], [3, -1.52, 11, 1.4]]) {
        const [x, , z] = onDome(turn, 0, far)
        boulder(k, x, 0, z, size, i)
      }
      for (let i = 0; i < 14; i++) {
        const [x, , z] = onDome(-1.7 + i * 0.26, 0, 10.5 + (i % 3) * 1.6)
        boulder(k, x, 0, z, 0.5 + (i % 4) * 0.28, i)
      }
    })
    const greens: Col[] = ['#3c9a6a', '#57b070', '#2f8468']
    ;[[-0.33, 8.8, 4.6], [-0.74, 9, 5.4], [-1.22, 8.4, 5], [-1.7, 8.4, 4.4], [0.2, 9.6, 3.4], [0.68, 9.2, 5.2], [1.08, 9, 4.8], [1.4, 8.6, 5.4]].forEach(([turn, r, h], i) => {
      const [x, , z] = onDome(turn, 0, r)
      kelp(k, x, z, h, greens[i % 3])
    })
    whale(k)
    shoals(k)
    jelly(k, k.root, [-4.6, 3.3, -9.5], 2.1, '#d99af0', 0.4, 0.4)
    jelly(k, k.root, [2.2, 6.4, -9], 1.6, '#ff9ab0', 0.4, 0.4)
    jelly(k, k.root, [-9, 3.4, -4.5], 2.2, '#ffb0a0', 0.4, 0.4)
    jelly(k, k.root, [9.5, 3.8, -4], 2, '#d99af0', 0.4, 0.4)
    beams(k)

    // Bubbles in columns outside the glass, and fine drifting specks everywhere out there.
    const bubble = bubblePicture()
    for (const [turn, r, size] of [[-0.42, 7, 0.17], [0.4, 7.4, 0.15], [-1.1, 7, 0.17], [1.2, 7.2, 0.17]]) {
      const [x, , z] = onDome(turn, 0, r)
      const column = k.particles(22, '#dffaff', size, [x, 4, z], [0.7, 8, 0.7], [0, 0.65, 0], {sway: 0.25, opacity: 0.95})
      ;(column.material as THREE.PointsMaterial).map = bubble
    }
    k.particles(150, '#c8f4f6', 0.05, [0, 3.5, -11], [26, 7, 7], [0.03, 0.05, 0], {sway: 0.12, opacity: 0.55})

    // Light coming back off the sea behind the dealer edges his helmet and shoulders.
    // The lamp over the hatch, which faces away from the sun.
    k.point('#ffd9a0', 2.2, 3.6, 2.3, -2.6, 3.5)
    k.point('#7fe6ff', 1.6, 0, 2.7, -2.7, 3.5)
    dressDealer(k)
    dressTable(k)
    ripple(k)
  },
}
