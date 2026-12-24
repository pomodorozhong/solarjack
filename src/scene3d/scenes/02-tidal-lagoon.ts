import * as THREE from 'three'
import type {Col, Kit, SceneDef, Vec} from '../kit.ts'
import {chestOf} from '../dealer.ts'
import {drape, frontOf, loft, tube} from '../shapes.ts'
import {edgeOf} from '../table.ts'
import {PI, base} from './props.ts'

// The idea: a sea chart come to life. Flat, cut-out night sky; water drawn as glowing
// lines; one moon path; and on the cold pier a single warm lamp beside the cards.

/** The seat, and the level of the water below the deck. */
const EYE_Z = 1.31
const SEA = -0.5
/** Where the moon hangs: to the right of straight ahead, and above the horizon, in radians. */
const MOON = {turn: 0.4, rise: 0.165}

const WOOD = ['#6f6257', '#5e5550', '#7d6e5f']
const POST = '#4e4640'
const DARK = '#2c2c34'
const ROPE = '#c9ac78'
const BRASS = '#c9923f'
const CORAL = '#dd5f41'
const AMBER = '#ffb45c'
const PALE = '#e4dcc6'

const rgb = (c: Col, power = 1) => new THREE.Color(c).multiplyScalar(power)

const NOISE = `
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
// A cut between two flat tones, one pixel soft.
float cut( float edge, float v ) { float w = max( fwidth( v ), 0.0001 ); return smoothstep( edge - w, edge + w, v ); }
`

/** The sky as flat cut-outs: stepped night blue, a ringed moon, thin cloud and islands on the horizon. */
const nightSky = (k: Kit) => {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      time: {value: 0},
      moon: {value: new THREE.Vector2(MOON.turn, MOON.rise)},
      high: {value: rgb('#050b22')},
      low: {value: rgb('#17507a')},
      disc: {value: rgb('#e6f0ff', 1.18)},
      crater: {value: rgb('#a9c4e4')},
      cloud: {value: rgb('#1d4568')},
      silver: {value: rgb('#7fb0d4')},
      far: {value: rgb('#123a59')},
      near: {value: rgb('#0a2540')},
      haze: {value: rgb('#1b5a7c')},
    },
    vertexShader: `varying vec3 at;
void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); at = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `uniform float time; uniform vec2 moon; uniform vec3 high, low, disc, crater, cloud, silver, far, near, haze; varying vec3 at;
${NOISE}
void main() {
  vec3 d = normalize( at );
  vec2 a = vec2( atan( d.x, - d.z ), asin( d.y ) );
  // The night falls in steps, each with a slow wave along its edge.
  float rise = a.y * 11.0 + sin( a.x * 3.0 ) * 0.25 + sin( a.x * 7.0 + 1.0 ) * 0.1;
  float stair = floor( rise ) + smoothstep( 0.5 - fwidth( rise ), 0.5 + fwidth( rise ), fract( rise ) ) - 0.5;
  vec3 c = mix( low, high, pow( clamp( stair / 6.5, 0.0, 1.0 ), 0.62 ) );
  // Stars, a few of them larger and twinkling.
  vec2 g = vec2( a.x, a.y ) * 26.0, cell = floor( g );
  float pick = hash( cell );
  vec2 spot = vec2( hash( cell + 3.1 ), hash( cell + 7.7 ) ) * 0.7 + 0.15;
  float size = ( 0.018 + 0.045 * pow( hash( cell + 1.3 ), 5.0 ) ) * ( 0.85 + 0.15 * sin( time * 1.6 + pick * 60.0 ) );
  // The softness comes from the sky itself: the cells jump, and would draw their own borders.
  float soft = length( fwidth( a ) ) * 13.0;
  float star = ( 1.0 - smoothstep( size - soft, size + soft, length( fract( g ) - spot ) ) ) * step( 0.52, pick ) * smoothstep( 0.05, 0.2, a.y );
  c = mix( c, vec3( 0.75, 0.88, 1.0 ), star * ( 0.45 + 0.55 * hash( cell + 5.0 ) ) );
  // The moon and the rings of light round it.
  vec2 m = ( a - moon ) * vec2( cos( moon.y ), 1.0 );
  float r = length( m );
  c += silver * ( 0.06 * ( 1.0 - cut( 0.34, r ) ) + 0.09 * ( 1.0 - cut( 0.2, r ) ) + 0.14 * ( 1.0 - cut( 0.112, r ) ) );
  float pits = 1.0 - cut( 0.017, length( m - vec2( -0.022, 0.018 ) ) );
  pits = max( pits, 1.0 - cut( 0.011, length( m - vec2( 0.02, 0.031 ) ) ) );
  pits = max( pits, 1.0 - cut( 0.022, length( ( m - vec2( 0.018, -0.02 ) ) * vec2( 0.8, 1.2 ) ) ) );
  pits = max( pits, 1.0 - cut( 0.008, length( m - vec2( -0.034, -0.02 ) ) ) );
  pits = max( pits, cut( 0.066, length( m - vec2( 0.012, 0.012 ) ) ) * 0.8 );
  c = mix( c, mix( disc, crater, pits ), 1.0 - cut( 0.068, r ) );
  // Long thin clouds, silver where the moon is behind them.
  vec2 q = vec2( a.x * 2.4 + 3.35 + time * 0.004, a.y * 21.0 + 0.6 );
  float bank = noise( q ) * 0.62 + noise( q * vec2( 2.7, 1.6 ) + 9.0 ) * 0.38 - abs( a.y - 0.15 ) * 1.3;
  float lit = 1.0 - smoothstep( 0.05, 0.42, r );
  c = mix( c, mix( cloud * 0.75, cloud * 1.5, lit ), cut( 0.55, bank ) * 0.9 );
  c = mix( c, mix( cloud, silver, lit ), cut( 0.615, bank ) * ( 0.25 + 0.6 * lit ) );
  // Two rows of islands, low under the moon so that its path runs out to the open sea.
  float open = smoothstep( 0.05, 0.3, abs( a.x - moon.x ) );
  float back = ( noise( vec2( a.x * 5.0, 2.0 ) ) * 0.075 + noise( vec2( a.x * 19.0, 5.0 ) ) * 0.012 ) * open;
  float front = ( noise( vec2( a.x * 7.0 + 40.0, 8.0 ) ) * 0.075 - 0.024 + noise( vec2( a.x * 34.0, 1.0 ) ) * 0.008 ) * open;
  c = mix( c, haze, 1.0 - cut( 0.012, a.y + noise( vec2( a.x * 9.0, time * 0.05 ) ) * 0.006 ) );
  c = mix( c, far, 1.0 - cut( back, a.y ) );
  c = mix( c, near, 1.0 - cut( front, a.y ) );
  c = mix( c, haze, 1.0 - cut( 0.004, a.y ) );
  gl_FragColor = vec4( c, 1.0 );
}`,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(68, 32, 20), material)
  // Drawn after everything solid, and behind it all, so that no hidden sky is worked out.
  dome.renderOrder = 2
  k.root.add(dome)
  k.tick(time => (material.uniforms.time.value = time))
}

/** A light that the water mirrors: where it is, how wide its streak is, and its colour. */
type Shine = {at: Vec; wide: number; color: THREE.Color}

/**
 * The water: flat tones, a net of glowing lines, foam round everything that stands in it, the moon's
 * path, and a broken streak under every lamp. One surface, one draw.
 */
const water = (k: Kit, shines: Shine[], posts: Vec[], jellies: Vec[]) => {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: {value: 0},
      eye: {value: new THREE.Vector3(0, 1.4 - SEA, EYE_Z)},
      moon: {value: new THREE.Vector2(Math.sin(MOON.turn), -Math.cos(MOON.turn))},
      deep: {value: rgb('#06294a')},
      mid: {value: rgb('#0a466a')},
      pale: {value: rgb('#12708a')},
      line: {value: rgb('#27b7b4')},
      crest: {value: rgb('#8ffff0', 1.12)},
      silver: {value: rgb('#dcebff', 1.05)},
      soft: {value: rgb('#4f9cc4')},
      haze: {value: rgb('#1b5a7c')},
      shines: {value: shines.map(s => new THREE.Vector4(s.at[0], s.at[1] - SEA, s.at[2], s.wide))},
      tints: {value: shines.map(s => s.color)},
      posts: {value: posts.map(p => new THREE.Vector3(...p))},
      jellies: {value: jellies.map(p => new THREE.Vector3(...p))},
    },
    vertexShader: `varying vec2 at;
void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); at = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time; uniform vec3 eye, deep, mid, pale, line, crest, silver, soft, haze; uniform vec2 moon;
uniform vec4 shines[ ${shines.length} ]; uniform vec3 tints[ ${shines.length} ]; uniform vec3 posts[ ${posts.length} ]; uniform vec3 jellies[ ${jellies.length} ];
varying vec2 at;
${NOISE}
// How far a point is from the nearest edge between cells that slowly swim about.
float net( vec2 p ) {
  p += vec2( noise( p * 0.9 + time * 0.12 ), noise( p * 0.9 + 17.0 - time * 0.1 ) ) * 0.7;
  vec2 i = floor( p ), f = fract( p );
  float one = 9.0, two = 9.0;
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) {
    vec2 o = vec2( x, y );
    float h = hash( i + o ) * 6.283;
    float d = length( o + 0.5 + 0.36 * vec2( cos( h + time * 0.35 ), sin( h * 1.7 + time * 0.3 ) ) - f );
    if ( d < one ) { two = one; one = d; } else two = min( two, d );
  }
  return two - one;
}
float swell( vec2 p ) { return noise( p * 0.5 + vec2( time * 0.05, time * 0.08 ) ) * 0.62 + noise( p * 1.3 - time * 0.06 ) * 0.38; }
// Broken strokes across the line of sight, which close up towards the horizon as real ones do.
float strokes( float side, float along ) { return noise( vec2( side * 11.0 + time * 0.1, log( along ) * 24.0 - time * 0.6 ) ) * 0.75 + noise( vec2( side * 5.0 - time * 0.07, log( along ) * 9.0 - time * 0.2 ) ) * 0.25; }
void main() {
  vec2 e = at - eye.xz;
  float d = length( e );
  // Further out the pattern is drawn larger, or it would turn to grain.
  float level = max( 0.0, log2( d / 6.0 ) ), s = exp2( floor( level ) ), t = smoothstep( 0.25, 0.75, fract( level ) );
  float sw = mix( swell( at / s ), swell( at / s * 0.5 ), t );
  float edge = t < 1.0 ? net( at / s * 0.85 ) : 0.0;
  if ( t > 0.0 ) edge = mix( edge, net( at / s * 0.425 ), t );
  vec3 c = mix( deep, mid, cut( 0.42, sw ) );
  c = mix( c, pale, cut( 0.63, sw ) * 0.8 );
  // Plankton gathers along the pier and in drifting patches, and there the lines glow.
  float pier = length( max( abs( at - vec2( 0.0, -0.4 ) ) - vec2( 2.6, 3.4 ), 0.0 ) );
  float bloom = max( 1.0 - pier / 2.6, noise( at * 0.16 + vec2( time * 0.015, 4.0 ) ) * 1.7 - 0.75 );
  bloom = clamp( bloom + ( sw - 0.5 ) * 0.7, 0.0, 1.0 );
  c = mix( c, pale, cut( 0.45, bloom ) * 0.55 );
  float width = 0.025 + 0.1 * smoothstep( 0.3, 0.75, sw ) + 0.05 * bloom;
  float aa = clamp( fwidth( at.x ) + fwidth( at.y ), 0.0, 1.5 ) / s;
  float web = 1.0 - smoothstep( width - aa * 0.6, width + aa * 0.6 + 0.006, edge );
  c = mix( c, line, web * ( 0.4 + 0.45 * cut( 0.3, bloom ) ) );
  c = mix( c, crest, web * cut( 0.62, bloom ) * 0.75 );
  // Jellyfish drifting just under the surface.
  for ( int i = 0; i < ${jellies.length}; i++ ) {
    vec2 j = at - jellies[ i ].xy - vec2( sin( time * 0.13 + float( i ) * 2.0 ), cos( time * 0.1 + float( i ) ) ) * 0.35;
    float r = length( j ) / ( jellies[ i ].z * ( 1.0 + 0.07 * sin( time * 1.1 + float( i ) * 1.9 ) ) );
    if ( r > 2.2 ) continue;
    float a = atan( j.y, j.x );
    float frill = 1.0 + 0.07 * cos( a * 9.0 );
    c = mix( c, line * 0.6, ( 1.0 - cut( 1.75, r ) ) * 0.45 );
    c = mix( c, line * 1.15, 1.0 - cut( frill, r ) );
    c = mix( c, crest * 0.8, ( 1.0 - cut( 0.74, r ) ) );
    c = mix( c, pale, ( 1.0 - cut( 0.17, abs( length( vec2( abs( j.x ), abs( j.y ) ) / jellies[ i ].z - 0.24 ) - 0.13 ) * 2.6 ) ) );
  }
  // Foam: a line round each post, and a ring that spreads from it and thins away.
  for ( int i = 0; i < ${posts.length}; i++ ) {
    float r = length( at - posts[ i ].xy );
    if ( r > posts[ i ].z + 1.3 ) continue;
    float ragged = ( noise( at * 5.0 + time * 0.3 ) - 0.5 ) * 0.1;
    float near = r - posts[ i ].z - 0.05 + ragged;
    c = mix( c, crest * 0.92, 1.0 - cut( 0.035 + 0.02 * sin( time * 0.9 + float( i ) ), near ) );
    float go = fract( time * 0.12 + float( i ) * 0.37 );
    c = mix( c, line, ( 1.0 - cut( 0.03 * ( 1.0 - go ), abs( near - go * 0.95 ) ) ) * ( 1.0 - go ) );
  }
  // The pier keeps the moon off a strip of water on its far side from the moon.
  vec2 under = abs( at - vec2( 0.0, -0.4 ) - vec2( - moon.x, - moon.y ) * 0.8 ) - vec2( 2.6, 3.4 );
  c *= 1.0 - 0.5 * ( 1.0 - cut( 0.0, max( under.x, under.y ) ) );
  float fog = 1.0 - exp( - pow( d * 0.021, 2.0 ) );
  c = mix( c, haze, fog );
  // The moon's path, widening out to the horizon.
  float along = dot( e, moon ), side = ( e.x * moon.y - e.y * moon.x );
  if ( along > 1.0 ) {
    float off = abs( side / along ), s1 = strokes( side / along, along );
    float reach = 0.05 + 0.035 * smoothstep( 3.0, 40.0, along );
    c = mix( c, soft, cut( 0.0, s1 - 0.2 - off / reach * 0.34 ) * 0.75 );
    c = mix( c, silver, cut( 0.0, s1 - 0.42 - off / reach * 0.42 ) );
  }
  // Each lamp's streak lies on the line from the eye to the lamp, about the place a still mirror would put it.
  for ( int i = 0; i < ${shines.length}; i++ ) {
    vec2 to = shines[ i ].xz - eye.xz;
    float far = length( to ); to /= far;
    float a = dot( e, to );
    if ( a < 1.0 ) continue;
    float mirror = far * eye.y / ( eye.y + shines[ i ].y );
    float off = abs( e.x * to.y - e.y * to.x );
    float fade = max( ( mirror - a ) / ( mirror * 0.42 ), ( a - mirror ) / ( far * 1.02 - mirror ) );
    float s1 = strokes( ( e.x * to.y - e.y * to.x ) / a + float( i ), a );
    c = mix( c, tints[ i ], cut( 0.0, s1 - 0.31 - off / ( shines[ i ].w * a / far ) * 0.4 - max( fade, 0.0 ) * 0.42 ) * 0.85 );
  }
  gl_FragColor = vec4( c, 1.0 );
}`,
  })
  const sea = new THREE.Mesh(new THREE.CircleGeometry(190, 48).rotateX(-PI / 2), material)
  sea.position.y = SEA
  // After the pier and the table, which hide much of it.
  sea.renderOrder = 1
  k.root.add(sea)
  k.tick(time => (material.uniforms.time.value = time))
}

/** Laid rope along a line of points: slanting strands, each with its own thin outline. */
const rope = (k: Kit, points: THREE.Vector3[], r: number, o: {parent?: THREE.Object3D; c?: Col; closed?: boolean; cast?: boolean} = {}) => {
  const curve = new THREE.CatmullRomCurve3(points, o.closed ?? false)
  const count = Math.max(2, Math.round(curve.getLength() / (r * 1.5)))
  const strand = new THREE.SphereGeometry(1, 7, 5)
  for (let i = 0; i < count; i++) {
    const t = curve.getTangentAt(i / count)
    const across = new THREE.Vector3(0, 1, 0).cross(t)
    if (across.lengthSq() < 0.01) across.set(1, 0, 0)
    // Strands lean the same way all along, which is what makes it read as twisted.
    const lean = t.clone().addScaledVector(across.normalize(), 0.35).addScaledVector(new THREE.Vector3(0, 1, 0), 0.75).normalize()
    const at = curve.getPointAt(i / count)
    const mesh = k.add(strand, o.c ?? ROPE, at.x, at.y, at.z, {parent: o.parent, line: 0.22, cast: o.cast ?? false})
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean)
    mesh.scale.set(r * 0.8, r * 1.5, r * 0.8)
  }
}

/** A coil of rope on the deck: one laid rope wound round and up, with its loose end trailing off towards `tail`. */
const coil = (k: Kit, x: number, z: number, r: number, turns: number, tail: number) => {
  const thick = 0.027
  const points: THREE.Vector3[] = []
  const at = (a: number, far: number, y: number) => points.push(new THREE.Vector3(x + Math.cos(a) * far, y, z + Math.sin(a) * far))
  // The loose end comes in along the deck and curls into the first turn.
  for (const [back, far] of [[1.25, 2.2], [0.95, 1.85], [0.6, 1.45], [0.28, 1.14]]) at(tail - back, r * far, thick)
  for (let i = 0; i <= turns * 12; i++) {
    const a = (i / 12) * PI * 2
    // No turn lies exactly on the one below.
    at(tail + a, r + Math.sin(a * 0.37 + r * 40) * 0.012, thick + (i / 12) * thick * 1.55)
  }
  rope(k, points, thick, {cast: true})
}

/** A jar of glowing plankton in a rope sling, which is what lights this pier. */
const jar = (k: Kit, x: number, y: number, z: number) => {
  k.cyl(0.085, 0.085, 0.22, k.glow('#4fd8cc', 1.25), x, y, z, {outline: false, cast: false, seg: 16})
  k.cyl(0.045, 0.06, 0.15, k.glow('#c8fff4', 1.5), x, y - 0.02, z, {outline: false, cast: false, seg: 12})
  for (const [h, r] of [[-0.125, 0.105], [0.12, 0.098]]) k.cyl(r, r, 0.035, DARK, x, y + h, z, {seg: 16, line: 0.6, cast: false})
  k.cyl(0.05, 0.085, 0.05, DARK, x, y + 0.16, z, {seg: 16, line: 0.6, cast: false})
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.3
    k.cyl(0.008, 0.008, 0.24, DARK, x + Math.cos(a) * 0.09, y, z + Math.sin(a) * 0.09, {seg: 6, outline: false, cast: false})
  }
  k.add(new THREE.TorusGeometry(0.045, 0.008, 6, 16), DARK, x, y + 0.21, z, {line: 0.4, cast: false})
}

/** A fisher's hut on stilts. `x`, `z` is its middle, and it faces the pier unless turned. */
const hut = (k: Kit, x: number, z: number, s: number, turn: number, o: {wide?: number; wall?: Col; roof?: Col; dark?: boolean} = {}) => {
  const g = new THREE.Group()
  g.position.set(x, SEA, z)
  g.scale.setScalar(s)
  g.rotation.y = Math.atan2(-x, EYE_Z - z) + turn
  k.root.add(g)
  const p = {parent: g, cast: false, line: 1.5}
  const thin = {...p, line: 0.8}
  const bare = {...p, outline: false}
  const w = o.wide ?? 2
  const wall = o.wall ?? '#4a6076'
  const roof = o.roof ?? '#2b3f58'
  const beam = '#35465a'
  // Stilts and their braces, and a deck that is wider than the house.
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.cyl(0.07, 0.085, 1.5, beam, sx * (w / 2 + 0.15), 0.65, sz * 0.85, {...p, seg: 7})
  for (const sx of [-1, 1]) k.limb([sx * (w / 2 + 0.1), 0.15, 0.88], [0, 1.15, 0.88], 0.03, beam, thin)
  k.box(w + 0.8, 0.1, 2.5, '#5b6b78', 0, 1.35, 0.1, p)
  for (let i = 0; i * 0.35 < w + 0.7; i++) k.box(0.025, 0.104, 0.02, beam, -w / 2 - 0.3 + i * 0.35, 1.35, 1.36, bare)
  // Walls of upright boards.
  k.box(w, 1.25, 1.5, wall, 0, 2.02, -0.2, p)
  for (let i = 1; i * 0.25 < w; i++) k.box(0.022, 1.2, 0.02, beam, -w / 2 + i * 0.25, 2.02, 0.555, bare)
  k.box(w + 0.1, 0.09, 1.6, beam, 0, 2.6, -0.2, thin)
  // A door, and a window with a lamp behind it and shutters thrown open.
  const dx = -w * 0.27
  k.box(0.46, 0.92, 0.06, '#7a5a44', dx, 1.86, 0.57, thin)
  for (const y of [1.6, 2.1]) k.box(0.4, 0.05, 0.03, beam, dx, y, 0.61, bare)
  k.ball(0.03, BRASS, dx + 0.15, 1.85, 0.62, bare)
  const window = (wx: number, ww: number) => {
    k.box(ww + 0.14, 0.62, 0.06, '#8a6a4c', wx, 2.08, 0.57, thin)
    if (o.dark) k.box(ww, 0.48, 0.02, '#152638', wx, 2.08, 0.61, bare)
    else {
      k.box(ww, 0.48, 0.02, k.glow('#ff9a3e', 1.05), wx, 2.08, 0.61, bare)
      k.box(ww * 0.62, 0.3, 0.02, k.glow('#ffd48a', 1.3), wx, 2.04, 0.616, bare)
    }
    k.box(0.035, 0.5, 0.03, '#5a4334', wx, 2.08, 0.63, bare)
    k.box(ww, 0.035, 0.03, '#5a4334', wx, 2.1, 0.63, bare)
    for (const sd of [-1, 1]) k.box(0.2, 0.6, 0.04, '#3f7f88', wx + sd * (ww / 2 + 0.19), 2.08, 0.6, thin)
  }
  window(w * 0.2, 0.5)
  // Thatch in three overlapping courses, with a ridge pole.
  for (let i = 0; i < 3; i++) {
    const roofing = k.add(new THREE.CylinderGeometry(0.52 - i * 0.17, 0.86 - i * 0.2, 0.42, 4).rotateY(PI / 4), i % 2 ? '#35506c' : roof, 0, 2.82 + i * 0.33, -0.1, p)
    roofing.scale.set((w + 0.9) * 0.86, 1, 2.5 * 0.86)
  }
  k.limb([-w * 0.16, 3.72, -0.1], [w * 0.16, 3.72, -0.1], 0.06, beam, thin)
  // A rail along the front with a gap for the ladder.
  for (const rx of [-w / 2 - 0.33, 0.05, w / 2 + 0.33]) k.box(0.06, 0.55, 0.06, beam, rx, 1.66, 1.28, thin)
  k.box(w / 2 + 0.3, 0.05, 0.05, beam, w / 4 + 0.19, 1.9, 1.28, thin)
  for (const lx of [-0.2, 0.2]) k.limb([dx + lx, -0.1, 1.62], [dx + lx, 1.75, 1.36], 0.025, '#7a6552', thin)
  for (let i = 0; i < 5; i++) k.box(0.4, 0.035, 0.035, '#7a6552', dx, 0.15 + i * 0.28, 1.6 - i * 0.04, bare)
}

/** An open boat, pointed at both ends: a skin of ribs from bow to stern. `turned` makes the inside of it. */
const hull = (long: number, wide: number, deep: number, turned: boolean): THREE.BufferGeometry => {
  const [along, round] = [20, 10]
  const positions: number[] = []
  const index: number[] = []
  for (let i = 0; i <= along; i++) {
    const u = (i / along) * 2 - 1
    const w = wide * (1 - Math.abs(u) ** 2.4) + 0.012
    const sheer = 0.16 * u * u
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * PI
      positions.push(u * long, sheer - Math.sin(a) ** 0.7 * deep * (1 - 0.35 * u * u), Math.cos(a) * w)
      if (i === along || j === round) continue
      const [a0, b0] = [i * (round + 1) + j, (i + 1) * (round + 1) + j]
      const face = [a0, b0, a0 + 1, b0, b0 + 1, a0 + 1]
      index.push(...(turned ? face.reverse() : face))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const boat = (k: Kit, x: number, z: number, turn: number) => {
  const g = new THREE.Group()
  g.position.set(x, SEA + 0.22, z)
  g.rotation.y = turn
  k.root.add(g)
  const p = {parent: g, cast: false}
  k.batch(() => {
    k.add(hull(1.5, 0.52, 0.42, true), '#3f7f88', 0, 0, 0, p)
    k.add(hull(1.44, 0.47, 0.34, false), '#7a6552', 0, 0, 0, {...p, outline: false})
    for (const s of [-1, 1]) {
      const edge = Array.from({length: 11}, (_, i): Vec => {
        const u = i / 5 - 1
        return [u * 1.5, 0.16 * u * u + 0.01, s * (0.52 * (1 - Math.abs(u) ** 2.4) + 0.012)]
      })
      k.add(tube(edge, edge.map(() => 0.032), 8, 3), PALE, 0, 0, 0, {...p, line: 0.6})
    }
    for (const u of [-0.75, 0, 0.7]) k.rbox(0.24, 0.035, 0.86 - Math.abs(u) * 0.22, '#a08468', u, -0.06, 0, {...p, line: 0.6})
    // Oars laid across the seats, and a coil of rope in the bow.
    for (const s of [-1, 1]) {
      k.limb([-0.95, 0.02, s * 0.16], [1.0, 0.03, s * 0.24], 0.018, '#c0a27a', {...p, line: 0.5})
      k.rbox(0.4, 0.025, 0.13, '#c0a27a', 1.2, 0.05, s * 0.25, {...p, line: 0.5})
    }
    k.limb([-1.12, -0.05, 0], [-1.12, 1.33, 0], 0.025, POST, {...p, line: 0.7})
    k.limb([-1.12, 1.29, 0], [-0.86, 1.32, 0], 0.016, POST, {...p, line: 0.6})
    const glass = {...p, outline: false}
    k.cyl(0.06, 0.07, 0.15, k.glow('#ffb04e', 1.7), -0.88, 1.15, 0, {...glass, seg: 10})
    for (const y of [1.06, 1.24]) k.cyl(0.085, 0.085, 0.03, DARK, -0.88, y, 0, {...p, line: 0.6, seg: 10})
    k.add(new THREE.TorusGeometry(0.12, 0.022, 6, 18), ROPE, 0.32, -0.05, 0.05, {...p, rx: PI / 2, line: 0.4})
  }, g)
  k.tick(time => {
    g.position.y = SEA + 0.22 + Math.sin(time * 0.8) * 0.03
    g.rotation.set(Math.sin(time * 0.7) * 0.035, turn + Math.sin(time * 0.23) * 0.04, Math.sin(time * 0.55 + 1) * 0.02)
  })
}

/** The pier: worn boards on beams, posts in the water, and the things a harbour leaves lying about. */
const pier = (k: Kit) => {
  const rows = 17
  for (let i = 0; i < rows; i++) {
    const z = 2.55 - i * 0.375
    // Each row is two boards, butted in a different place, with ends that do not quite line up.
    const joint = (k.rand() - 0.5) * 2.6
    const ends = [-2.62 - k.rand() * 0.14, joint, 2.62 + k.rand() * 0.14]
    for (let n = 0; n < 2; n++) {
      const [a, b] = [ends[n], ends[n + 1]]
      const y = -0.03 + k.rand() * 0.012
      k.box(b - a - 0.02, 0.06, 0.345, WOOD[Math.floor(k.rand() * 3)], (a + b) / 2, y, z, {ry: (k.rand() - 0.5) * 0.008, line: 0.6})
      const mark = {outline: false, cast: false}
      for (const x of [a + 0.07, b - 0.09]) for (const dz of [-0.1, 0.1]) k.cyl(0.013, 0.013, 0.004, DARK, x, y + 0.032, z + dz, {...mark, seg: 8})
      // Grain and cracks: long thin slivers.
      for (let g = 0; g < 4; g++) {
        const long = 0.18 + k.rand() * 0.5
        const x = a + 0.3 + k.rand() * Math.max(0.1, b - a - 0.9)
        k.add(new THREE.CircleGeometry(0.5, 6).rotateX(-PI / 2), g ? '#4a423d' : '#94836f', x + long / 2, y + 0.0315, z + (k.rand() - 0.5) * 0.26, mark).scale.set(long, 1, 0.012)
      }
    }
  }
  for (const x of [-2.3, 0, 2.3]) k.box(0.16, 0.2, 6.3, POST, x, -0.16, -0.45, {line: 0.8, cast: false})
  k.box(5.2, 0.17, 0.08, POST, 0, -0.14, -3.66, {line: 0.8, cast: false})
  // Beside the seat an edge beam closes the slots between the uneven board ends, where bright water showed as slivers.
  for (const x of [-2.69, 2.69]) k.box(0.18, 0.1, 1.9, POST, x, -0.12, 1.92, {line: 0.8, cast: false})

  for (const side of [-1, 1]) {
    const x = side * 2.5
    for (let i = 0; i < 4; i++) {
      const z = 1.6 - i * 1.7
      const tall = i % 2 ? 1.32 : 1.44
      k.cyl(0.085, 0.105, tall + 0.8, POST, x, (tall - 0.8) / 2, z, {seg: 9})
      k.cyl(0.092, 0.092, 0.05, '#8a7a68', x, tall, z, {seg: 9, line: 0.6})
      for (const y of [0.98, 1.025, 1.07]) k.add(new THREE.TorusGeometry(0.105, 0.021, 7, 18), ROPE, x, y, z, {rx: PI / 2, line: 0.35, cast: false})
      if (i % 2 === 0) jar(k, x, tall + 0.17, z)
    }
    k.limb([x + side * 0.02, 1.02, 1.9], [x + side * 0.02, 1.02, -3.75], 0.038, WOOD[0])
    k.limb([x + side * 0.02, 0.52, 1.9], [x + side * 0.02, 0.52, -3.6], 0.026, WOOD[1], {line: 0.8})
  }
  // Rope, not wood, closes the end of the pier behind the dealer.
  for (const s of [-1, 1]) rope(k, [[s * 2.5, 1.04, -3.5], [s * 2.15, 0.72, -3.55], [s * 1.75, 0.62, -3.55]].map(p => new THREE.Vector3(...(p as Vec))), 0.026)
  for (const s of [-1, 1]) {
    k.cyl(0.1, 0.13, 0.62, POST, s * 1.72, 0.3, -3.5, {seg: 10})
    k.cyl(0.14, 0.12, 0.09, '#8a7a68', s * 1.72, 0.64, -3.5, {seg: 10, line: 0.7})
  }

  // A life ring on the left rail.
  const ring = {ry: PI / 2, line: 0.8}
  k.add(new THREE.TorusGeometry(0.23, 0.062, 10, 32), PALE, -2.41, 0.83, -2.65, ring)
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.23, 0.067, 10, 8, 0.55), CORAL, -2.41, 0.83, -2.65, {ry: PI / 2, rz: (i / 4) * PI * 2 + 0.5, line: 0.4, cast: false})

  // A crate of floats with a net over its lip, a coil of rope, and a bucket.
  const crate = (x: number, z: number, y: number, s: number, ry: number) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = ry
    k.root.add(g)
    const p = {parent: g, line: 0.6}
    k.box(0.56 * s, 0.4 * s, 0.4 * s, '#4c4038', 0, 0.2 * s, 0, {...p, outline: false})
    for (const y1 of [0.07, 0.2, 0.33]) {
      for (const d of [-1, 1]) {
        k.box(0.62 * s, 0.105 * s, 0.025, '#8f7355', 0, y1 * s, d * 0.215 * s, p)
        k.box(0.025, 0.105 * s, 0.43 * s, '#7d6449', d * 0.3 * s, y1 * s, 0, p)
      }
    }
    for (const sx of [-1, 1]) for (const d of [-1, 1]) k.box(0.05, 0.42 * s, 0.03, '#a38562', sx * 0.26 * s, 0.21 * s, d * 0.235 * s, {...p, cast: false})
    for (let i = 0; i < 6; i++) k.ball(0.085 * s, [CORAL, PALE, '#3f9a98'][i % 3], (((i % 3) - 1) * 0.17) * s, 0.42 * s, (i > 2 ? 0.09 : -0.09) * s, p)
  }
  crate(-2.02, -1.0, 0, 1, 0.28)
  crate(2.05, 0.2, 0, 0.85, -0.2)
  coil(k, -1.98, -0.18, 0.18, 3, 1.9)
  coil(k, 1.95, -0.62, 0.17, 3, 3.5)

  // The dealer's air pump: a brass drum on a wooden stand with a wheel on its side.
  k.rbox(0.62, 0.1, 0.5, '#7d6449', 1.85, 0.06, -2.35)
  k.cyl(0.17, 0.17, 0.42, BRASS, 1.85, 0.34, -2.35, {seg: 22})
  for (const y of [0.16, 0.34, 0.52]) k.cyl(0.182, 0.182, 0.035, '#8f622a', 1.85, y, -2.35, {seg: 22, line: 0.5, cast: false})
  k.cyl(0.06, 0.12, 0.09, '#8f622a', 1.85, 0.6, -2.35, {seg: 16, line: 0.6})
  k.cyl(0.075, 0.075, 0.03, DARK, 1.79, 0.42, -2.17, {rx: PI / 2, seg: 18, line: 0.5, cast: false})
  k.cyl(0.058, 0.058, 0.035, PALE, 1.79, 0.42, -2.17, {rx: PI / 2, seg: 18, outline: false, cast: false})
  k.box(0.008, 0.05, 0.004, CORAL, 1.8, 0.43, -2.15, {rz: -0.6, outline: false, cast: false})
  k.add(new THREE.TorusGeometry(0.25, 0.025, 8, 28), CORAL, 1.56, 0.42, -2.35, {ry: PI / 2, line: 0.7})
  for (let i = 0; i < 3; i++) k.box(0.025, 0.48, 0.03, CORAL, 1.56, 0.42, -2.35, {rx: (i / 3) * PI, line: 0.4, cast: false})

  // A net hung over the right rail to dry, with its floats.
  const net = (u: number, v: number): Vec => [2.44 - Math.sin(v * PI) * 0.09, 1.04 - v * (0.62 + 0.16 * Math.sin(u * 9)), -0.35 - u * 1.25 + Math.sin(v * 5 + u * 7) * 0.025]
  const cord = {outline: false, cast: false}
  for (let i = 0; i <= 12; i++) {
    for (let j = 0; j < 7; j++) {
      // Each knot hangs from two in the row above, half a mesh to either side.
      const knot = (n: number, m: number) => net(Math.min(1, Math.max(0, (n + (m % 2) / 2) / 12)), m / 7)
      const step = j % 2 ? 1 : -1
      k.limb(knot(i, j), knot(i, j + 1), 0.0055, '#8fb0a4', cord)
      if (i + step >= 0 && i + step <= 12) k.limb(knot(i, j), knot(i + step, j + 1), 0.0055, '#8fb0a4', cord)
    }
  }
  for (let i = 0; i < 6; i++) k.ball(0.05, i % 2 ? PALE : CORAL, ...net(0.06 + i * 0.175, 1), {line: 0.5})

  // A ladder down to the water on the left.
  for (const z of [0.42, 0.86]) k.limb([-2.72, -0.9, z], [-2.72, 0.62, z], 0.032, WOOD[2])
  for (let i = 0; i < 4; i++) k.limb([-2.72, -0.35 + i * 0.27, 0.42], [-2.72, -0.35 + i * 0.27, 0.86], 0.02, WOOD[2], {line: 0.6})
}

/** What makes the table a piece of this pier: a barrel for a foot, rope round the rail, cleats and a lamp. */
const dressTable = (k: Kit) => {
  const table = k.table!
  const edge = edgeOf('round')
  const [cz, rx, rz] = [-0.405, 1.16, 0.955]
  const on = {parent: table}
  const small = {...on, cast: false, line: 0.4}
  /** A place on the edge, and the ways out from it and along it. */
  const place = (degrees: number) => {
    const a = (degrees / 180) * PI
    const out = new THREE.Vector3(Math.cos(a) / rx, 0, Math.sin(a) / rz).normalize()
    return {at: new THREE.Vector3(Math.cos(a) * rx, 0, cz + Math.sin(a) * rz), out, along: new THREE.Vector3(-out.z, 0, out.x)}
  }
  k.batch(() => {
    // The rope that runs round under the rail.
    rope(k, edge.filter((_, i) => i % 2 === 0).map(p => new THREE.Vector3(p.x - p.nx * 0.018, 0.722, p.z - p.nz * 0.018)), 0.02, {parent: table, closed: true})
    for (const spot of [38, 142, 0, 180, 222, 318]) {
      const {at, out, along} = place(spot)
      for (let i = 0; i < 6; i++) {
        const loop = Array.from({length: 17}, (_, n): Vec => {
          const a = (n / 16) * PI * 2 - PI / 2
          const p = at.clone().addScaledVector(out, -0.065 + Math.cos(a) * 0.073).addScaledVector(along, (i - 2.5) * 0.021 + (n / 16) * 0.012)
          return [p.x, 0.786 + Math.sin(a) * 0.052, p.z]
        })
        k.add(tube(loop, loop.map(() => 0.0125), 7, 2), i % 2 ? ROPE : '#b3966a', 0, 0, 0, {...small, line: 0.3})
      }
    }
    for (const spot of [66, 114]) {
      const {at, out} = place(spot)
      const g = new THREE.Group()
      g.position.copy(at).addScaledVector(out, 0)
      g.position.y = 0.67
      g.rotation.y = Math.atan2(out.x, out.z)
      table.add(g)
      const p = {...small, parent: g}
      k.rbox(0.09, 0.035, 0.016, '#8f622a', 0, 0, -0.022, p)
      for (const s of [-1, 1]) k.cyl(0.011, 0.013, 0.04, BRASS, s * 0.024, 0, 0, {...p, rx: PI / 2, seg: 10})
      k.add(tube([[-0.088, 0.012, 0.018], [-0.04, 0, 0.024], [0.04, 0, 0.024], [0.088, 0.012, 0.018]], [0.008, 0.014, 0.014, 0.008], 10), BRASS, 0, 0, 0, p)
    }
    // The barrel. It bulges wide and low, or the frame would hide all of it from the seat.
    k.add(loft([[0.016, 0.56, 0.56], [0.26, 0.62, 0.62], [0.6, 0.5, 0.5]], {power: 2, seg: 40}), '#7b5c42', 0, 0, cz, on)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2
      const seam = [[0.02, 0.562], [0.14, 0.604], [0.26, 0.62], [0.43, 0.578], [0.59, 0.504]].map(([y, r]): Vec => [Math.cos(a) * r, y, cz + Math.sin(a) * r])
      k.add(tube(seam, seam.map(() => 0.006), 6, 3), '#43332a', 0, 0, 0, {...on, outline: false, cast: false})
    }
    for (const [y, r] of [[0.13, 0.607], [0.4, 0.594], [0.54, 0.534]]) k.cyl(r, r, 0.045, BRASS, 0, y, cz, {...small, seg: 40, line: 0.5})

    // A storm lamp, the only warm light on the pier.
    const [x, y, z] = [0.7, 0.8, 0.02]
    k.foot(0.062, x, y, z, {parent: table, line: 0.4})
    k.cyl(0.05, 0.062, 0.035, '#8a5a28', x, y + 0.02, z, {...small, seg: 20, cast: true})
    k.cyl(0.028, 0.045, 0.02, '#5e3c1e', x, y + 0.047, z, {...small, seg: 18})
    k.cyl(0.034, 0.038, 0.09, k.glow('#ff9d3c', 1.15), x, y + 0.1, z, {...small, outline: false, seg: 16})
    k.ball(1, k.glow('#fff0b8', 1.9), x, y + 0.09, z, {...small, outline: false}).scale.set(0.016, 0.03, 0.016)
    k.cyl(0.03, 0.046, 0.03, '#8a5a28', x, y + 0.162, z, {...small, seg: 18})
    k.cyl(0.018, 0.018, 0.025, '#5e3c1e', x, y + 0.187, z, {...small, seg: 14})
    for (const s of [-1, 1]) k.add(tube([[s * 0.05, 0.03, 0], [s * 0.062, 0.1, 0], [s * 0.04, 0.165, 0]], [0.006, 0.006, 0.006], 8), '#8a5a28', x, y, z, {...small, line: 0.3})
    k.add(new THREE.TorusGeometry(0.045, 0.004, 6, 20, PI), DARK, x, y + 0.185, z, {...small, line: 0.3})
  }, table)
  // It stands a little above the lamp itself, or it would wash the brass out.
  const flame = k.point(AMBER, 1.1, 0.72, 1.24, 0.1, 5)
  k.tick(time => (flame.intensity = 1.1 + Math.sin(time * 7.3) * 0.02 + Math.sin(time * 11.9) * 0.015))

  // A crab that lives on the rail and shuffles a few steps now and then.
  const crab = new THREE.Group()
  table.add(crab)
  k.batch(() => {
    const p = {...small, parent: crab, line: 0.35}
    k.ball(1, CORAL, 0, 0.026, 0, {...p, cast: true}).scale.set(0.045, 0.024, 0.034)
    for (const s of [-1, 1]) {
      k.limb([s * 0.012, 0.045, 0.02], [s * 0.014, 0.062, 0.024], 0.003, CORAL, p)
      k.ball(0.0075, '#14202c', s * 0.014, 0.066, 0.025, {...p, outline: false})
      k.add(tube([[s * 0.036, 0.025, 0.015], [s * 0.062, 0.03, 0.032], [s * 0.052, 0.034, 0.052]], [0.007, 0.008, 0.012], 8), CORAL, 0, 0, 0, p)
      k.cone(0.008, 0.026, '#f08a62', s * 0.044, 0.035, 0.066, {...p, rx: PI / 2, seg: 8})
      k.cone(0.007, 0.024, '#f08a62', s * 0.058, 0.035, 0.066, {...p, rx: PI / 2, seg: 8})
      for (let i = 0; i < 3; i++) k.add(tube([[s * 0.036, 0.022, 0.006 - i * 0.015], [s * 0.066, 0.034, 0.004 - i * 0.021], [s * 0.076, 0.003, 0.004 - i * 0.024]], [0.005, 0.005, 0.003], 6), CORAL, 0, 0, 0, p)
    }
  }, crab)
  k.tick(time => {
    const beat = time % 11
    const walk = beat < 1.6 ? beat / 1.6 : beat < 6 ? 1 : beat < 7.6 ? 1 - (beat - 6) / 1.6 : 0
    const {at, out} = place(161 + walk * 5)
    const busy = walk > 0 && walk < 1
    crab.position.set(at.x - out.x * 0.065, 0.831 + (busy ? Math.abs(Math.sin(time * 16)) * 0.004 : 0), at.z - out.z * 0.065)
    crab.rotation.y = Math.atan2(out.x, out.z) + 1.5
  })
}

/**
 * A starfish that clings to the helmet. Every point is laid on the copper, so no arm sinks in or lifts off,
 * and its ink is a flat dark star underneath, a line wider all round.
 */
const starfish = (k: Kit, head: THREE.Object3D) => {
  const copper = frontOf([[-0.1, 0.182, 0.182], [0, 0.198, 0.198], [0.1, 0.17, 0.17], [0.165, 0.1, 0.1], [0.192, 0.03, 0.03]], 2)
  const out = new THREE.Vector3(-0.62, 0.68, 0.55).normalize()
  const right = new THREE.Vector3(0, 1, 0).cross(out).normalize()
  const up = out.clone().cross(right)
  /** The place `u`, `v` across the star, `lift` clear of the copper. */
  const on = (u: number, v: number, lift: number): Vec => {
    const d = out.clone().multiplyScalar(0.2).addScaledVector(right, u).addScaledVector(up, v).normalize()
    let [low, high] = [0.12, 0.24]
    for (let i = 0; i < 18; i++) {
      const r = (low + high) / 2
      if (r * d.z < copper(r * d.x, r * d.y)) low = r
      else high = r
    }
    return d.multiplyScalar(low + lift).toArray()
  }
  const [around, rows] = [60, 6]
  const reach = (a: number) => 0.027 + 0.041 * (0.5 + 0.5 * Math.cos(a * 5)) ** 1.5
  const star = (wider: number, height: number, lift: number) => {
    const positions: number[] = [...on(0, 0, lift + height)]
    const index: number[] = []
    for (let j = 1; j <= rows; j++) {
      const t = j / rows
      for (let i = 0; i < around; i++) {
        const a = (i / around) * PI * 2
        const r = (reach(a) + wider) * t
        positions.push(...on(Math.cos(a + 0.3) * r, Math.sin(a + 0.3) * r, lift + height * Math.sqrt(1 - t * t)))
        const [b, n] = [1 + (j - 1) * around, (i + 1) % around]
        if (j === 1) index.push(0, 1 + i, 1 + n)
        else index.push(b - around + i, b + i, b + n, b - around + i, b + n, b - around + n)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return geometry
  }
  const p = {parent: head, outline: false, cast: false}
  k.add(star(0.0048, 0, 0.003), k.glow(k.ink.color.getStyle(), 1), 0, 0, 0, p)
  k.add(star(0, 0.014, 0.004), '#f3cf7c', 0, 0, 0, p)
  k.ball(0.0055, '#fff3cf', ...on(0, 0, 0.018), p)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2 + 0.3
    for (const [r, lift] of [[0.021, 0.0165], [0.04, 0.013]]) k.ball(0.0042, '#fff3cf', ...on(Math.cos(a) * r, Math.sin(a) * r, lift), p)
  }
}

/** An old harbour diver: patched canvas, lead at the belt, a hose to the pump, and a starfish that came up with him. */
const dressDealer = (k: Kit) => {
  const {body, head} = k.dealer!
  k.batch(() => {
    const p = {parent: head, cast: false, line: 0.4}
    const dark = '#6e3f26'
    // The guard over the window. Its bars leave the eyes clear.
    for (const s of [-1, 1]) k.limb([s * 0.07, -0.076, 0.223], [s * 0.07, 0.076, 0.223], 0.0055, dark, {...p, line: 0.3})
    k.limb([-0.088, 0.054, 0.223], [0.088, 0.054, 0.223], 0.0055, dark, {...p, line: 0.3})
    // A hinge on one side of the window and a wing nut on the other.
    k.rbox(0.03, 0.06, 0.03, dark, -0.135, 0, 0.185, p)
    k.cyl(0.012, 0.012, 0.04, BRASS, 0.135, 0, 0.19, {...p, rx: PI / 2, seg: 10})
    for (const s of [-1, 1]) k.ball(1, BRASS, 0.135, s * 0.02, 0.208, p).scale.set(0.008, 0.017, 0.006)
    for (const s of [-1, 1]) for (const t of [-0.017, 0.017]) {
      k.limb([s * 0.214, 0.01 + t, -0.036], [s * 0.214, 0.01 + t, 0.036], 0.004, dark, {...p, outline: false})
      k.limb([s * 0.214, -0.026, t], [s * 0.214, 0.046, t], 0.004, dark, {...p, outline: false})
    }
    // A band riveted over the crown.
    k.add(new THREE.TorusGeometry(0.188, 0.011, 8, 28, PI * 0.8), dark, 0, 0, -0.02, {...p, rz: PI * 0.1})
    starfish(k, head)
    // Barnacles by the collar.
    for (const [x, y, r] of [[0.12, -0.12, 0.018], [0.145, -0.09, 0.013], [0.095, -0.135, 0.012]]) {
      k.cyl(r * 0.5, r, r * 1.1, PALE, x, y, Math.sqrt(0.034 - x * x) * 0.98, {...p, rx: PI / 2 - 0.3, ry: 0.6, seg: 8, line: 0.3})
    }
  }, head)
  k.batch(() => {
    const p = {parent: body, cast: false, line: 0.4}
    // The air hose: out of the back of the helmet, over the shoulder and down to the deck.
    const hose: Vec[] = [[0.1, 1.6, -0.16], [0.26, 1.63, -0.15], [0.4, 1.5, -0.12], [0.47, 1.2, -0.12], [0.5, 0.75, -0.2], [0.62, 0.25, -0.35]]
    k.add(tube(hose, hose.map(() => 0.025), 10, 8), '#a8492f', 0, 0, 0, {...p, cast: true, line: 0.7})
    const curve = new THREE.CatmullRomCurve3(hose.map(h => new THREE.Vector3(...h)))
    for (let i = 1; i < 24; i++) {
      const at = curve.getPointAt(i / 24)
      k.add(new THREE.TorusGeometry(0.0265, 0.0045, 6, 14), '#6e2c1e', at.x, at.y, at.z, {...p, outline: false}).quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(i / 24))
    }
    // Lead weights on the belt.
    const belt = (x: number) => 0.154 * (1 - Math.abs(x / 0.212) ** 2.5) ** 0.4
    for (const x of [-0.15, -0.085, 0.095, 0.16]) k.rbox(0.05, 0.08, 0.03, '#8b9aa6', x, 0.925, belt(x) + 0.012, {...p, ry: x * 2.2})
    // A rolled edge along the bottom of the copper collar. The lapels go in under it.
    k.add(loft([[1.277, 0.231, 0.179], [1.297, 0.236, 0.184], [1.317, 0.231, 0.179]], {power: 2.5, seg: 40}), '#8a4a2a', 0, 0, 0.004, {...p, line: 0.5})
    // Seen from above, its own outline is lost behind it below and in the copper above, so both lines are drawn as bands.
    for (const y of [1.2715, 1.317]) k.add(loft([[y, 0.2315, 0.1795], [y + 0.005, 0.2315, 0.1795]], {power: 2.5, seg: 40}), k.glow(k.ink.color.getStyle(), 1), 0, 0, 0.004, {...p, outline: false})
    // A pressure gauge clipped to the chest, turned the way the chest turns, and a patch sewn over the coat's edge.
    const front = chestOf(k.def.dealer)
    const gauge = new THREE.Group()
    gauge.position.set(-0.148, 1.142, front(-0.148, 1.142) + 0.014)
    gauge.rotation.y = -0.4
    body.add(gauge)
    const g = {...p, parent: gauge, rx: PI / 2}
    k.cyl(0.031, 0.031, 0.016, BRASS, 0, 0, 0, {...g, seg: 24})
    k.cyl(0.023, 0.023, 0.018, PALE, 0, 0, 0.001, {...g, seg: 20, outline: false})
    k.box(0.004, 0.02, 0.003, CORAL, -0.003, 0.004, 0.0105, {...p, parent: gauge, rz: 0.7, outline: false})
    k.add(drape(front, [[1.052, 0.112, 0.17], [1.112, 0.117, 0.178]], 0.019, 0.004), '#8d7348', 0, 0, 0, p)
  }, body)
  // The rest of the hose lies on the deck between the diver and the pump.
  k.batch(() => {
    const run: Vec[] = [[0.6, 0.3, -1.9], [0.72, 0.03, -2.05], [1.05, 0.03, -2.6], [1.45, 0.03, -2.75], [1.6, 0.06, -2.5], [1.72, 0.2, -2.38]]
    k.add(tube(run, run.map(() => 0.025), 10, 8), '#a8492f', 0, 0, 0, {line: 0.7})
  })
}

export const tidalLagoon: SceneDef = {
  ...base,
  name: 'Tidal Lagoon',
  mood: 'A pier at night over glowing water. Calm, cold, a little lonely.',
  sky: ['#050b22', '#17507a', '#1b5a7c'],
  fog: ['#164a6c', 0.017],
  hemi: ['#5c8cc8', '#1f5a68', 1],
  // The moon that lights the pier stands on the same side as the painted one, but higher, so shadows stay short.
  key: {color: '#b4d0ff', power: 2.3, pos: [4.2, 5.4, -7.4]},
  bloom: [0.4, 0.45, 1],
  floor: 0.2,
  outline: ['#050d1e', 0.011],
  table: {
    shape: 'round',
    felt: '#12555f',
    rim: '#8a6c50',
    leg: '#5d4a3c',
    trim: '#8f622a',
    line: '#9fe6d6',
    shoe: '#6b4a33',
    tray: '#4d382b',
    chips: [CORAL, '#2b7fa8', '#e2b65a', '#e9e2cf', '#2a3a52'],
    chipMark: '#f4ecd8',
    // The felt is a sea chart: depth lines, a compass rose under the bet, and waves along the edge.
    paint: c => {
      // The storm lamp's pool of light, cut in two flat rings like everything else here.
      for (const [r, color] of [[262, '#2f5c55'], [158, '#6b6a4c']] as const) {
        c.fillStyle = color
        c.beginPath()
        c.arc(700, 20, r, 0, PI * 2)
        c.fill()
      }
      c.strokeStyle = '#1c6f74'
      for (const [x, y, r] of [[-820, -620, 90], [820, 60, 110], [430, -1050, 80]]) {
        for (let n = 0; n < 5; n++) {
          c.lineWidth = n ? 4 : 8
          c.beginPath()
          for (let i = 0; i <= 60; i++) {
            const a = (i / 60) * PI * 2
            const far = r + n * 62 + Math.sin(a * 3 + x) * 22 + Math.sin(a * 5 + n * 0.4) * 14
            c.lineTo(x + Math.cos(a) * far * 1.25, y + Math.sin(a) * far)
          }
          c.stroke()
        }
      }
      // Scallops of water round the edge of the felt.
      c.lineWidth = 5
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * PI * 2
        for (const r of [44, 28, 12]) {
          c.beginPath()
          c.arc(Math.cos(a) * 985, -405 + Math.sin(a) * 785, r, 0, PI * 2)
          c.stroke()
        }
      }
      c.save()
      c.translate(0, -150)
      for (const [count, long, half] of [[8, 330, 34], [4, 470, 52]]) {
        for (let i = 0; i < count; i++) {
          c.save()
          c.rotate((i / count) * PI * 2 + (count === 8 ? PI / 8 : 0))
          for (const s of [-1, 1]) {
            c.fillStyle = s > 0 ? '#1f7a7c' : '#0d434e'
            c.beginPath()
            for (const [x, y] of [[0, -long], [s * half, -half * 1.6], [0, 0]]) c.lineTo(x, y)
            c.fill()
          }
          c.restore()
        }
      }
      c.lineWidth = 6
      for (const r of [215, 235]) (c.beginPath(), c.arc(0, 0, r, 0, PI * 2), c.stroke())
      c.restore()
    },
  },
  dealer: {
    head: 'diver',
    hat: 'none',
    outfit: 'coat',
    expression: 'calm',
    skin: '#c9a27a',
    shell: '#d0743e',
    cloth: '#d6ba86',
    accent: '#6b4630',
    shirt: '#3b5468',
    gloves: '#7a4a32',
    metal: '#e0ad52',
    hair: '#111',
    eye: '#7ff5ea',
  },
  cardBack: '#17627c',
  // An anchor over two waves.
  cardArt: c => {
    c.lineWidth = 17
    c.beginPath()
    c.arc(0, -142, 25, 0, PI * 2)
    c.moveTo(0, -116)
    c.lineTo(0, 98)
    c.moveTo(-54, -74)
    c.lineTo(54, -74)
    c.stroke()
    c.beginPath()
    c.arc(0, 4, 95, PI * 0.08, PI * 0.92)
    c.stroke()
    for (const s of [-1, 1]) {
      c.beginPath()
      for (const [x, y] of [[s * 120, 40], [s * 68, 10], [s * 104, -28]]) c.lineTo(x, y)
      c.fill()
    }
    c.lineWidth = 11
    for (const y of [152, 184]) {
      c.beginPath()
      for (let x = -120; x <= 120; x += 6) c.lineTo(x, y + Math.sin(x / 19) * 9)
      c.stroke()
    }
  },
  build: k => {
    nightSky(k)

    // The village keeps to the left, so the moon has the right to itself.
    const huts: [x: number, z: number, s: number, turn: number, o: {wide?: number; wall?: Col; roof?: Col; dark?: boolean}][] = [
      [-5.1, -11.6, 1, 0.3, {wide: 2.1}],
      [-10.6, -15.5, 1.15, -0.25, {wide: 2.7, wall: '#54606e', roof: '#3b3f56'}],
      [-4.6, -23, 1.1, -0.2, {wide: 1.8, wall: '#456578'}],
      [-15, -9.5, 1, 0.35, {wide: 2.2, wall: '#456578', dark: true}],
      [-14.5, -2.5, 1.05, -0.2, {wide: 1.9, roof: '#3b3f56'}],
      [11.4, -5.6, 1.05, -0.35, {wide: 2.3, wall: '#54606e'}],
      [17.5, -16, 1.1, 0.3, {wide: 1.9}],
    ]
    k.batch(() => {
      pier(k)
      for (const [x, z, s, turn, o] of huts) hut(k, x, z, s, turn, o)
      // A walkway joins the two nearest huts of the village.
      for (let i = 0; i < 12; i++) {
        const t = i / 11
        const [x, z] = [-6.6 - t * 2.4, -12.2 - t * 2.6]
        k.box(0.34, 0.06, 0.8, i % 2 ? '#5b6b78' : '#506070', x, 0.86 - Math.sin(t * PI) * 0.12, z, {ry: 0.83, cast: false, outline: false})
      }
      // Reeds in the shallows on both sides.
      for (const [cx, cz, n] of [[6.4, -1.2, 16], [-6.6, 0.6, 12]]) {
        for (let i = 0; i < n; i++) {
          const [x, z] = [cx + (k.rand() - 0.5) * 1.7, cz + (k.rand() - 0.5) * 1.1]
          const tall = 0.9 + k.rand() * 0.9
          const lean = (k.rand() - 0.5) * 0.5
          k.add(tube([[0, 0, 0], [lean * 0.25, tall * 0.55, 0], [lean, tall, 0]], [0.022, 0.018, 0.004], 5, 3), i % 3 ? '#2f7a72' : '#245f66', x, SEA, z, {cast: false, line: 0.6})
          if (i % 4 === 0) k.limb([x + lean * 0.7, SEA + tall * 0.85, z], [x + lean * 0.9, SEA + tall * 1.02, z], 0.04, '#7a5a44', {cast: false, line: 0.6})
        }
      }
    })
    dressTable(k)
    dressDealer(k)
    boat(k, -5.2, -3.2, -0.1)
    k.batch(() => rope(k, [new THREE.Vector3(-2.55, 0.7, -1.8), new THREE.Vector3(-3.1, 0.1, -2.4), new THREE.Vector3(-3.7, -0.1, -3.02)], 0.016))

    // A buoy with a slow lamp, alone on the moon's side.
    const buoy = new THREE.Group()
    buoy.position.set(7.0, SEA, -9.4)
    k.root.add(buoy)
    const p = {parent: buoy, cast: false}
    k.batch(() => {
      k.add(loft([[-0.2, 0.3, 0.3], [0.1, 0.5, 0.5], [0.34, 0.42, 0.42], [0.42, 0.2, 0.2]], {power: 2, seg: 24}), CORAL, 0, 0, 0, p)
      k.cyl(0.49, 0.5, 0.1, PALE, 0, 0.17, 0, {...p, line: 0.6, seg: 24})
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + 0.4
        k.limb([Math.cos(a) * 0.26, 0.4, Math.sin(a) * 0.26], [Math.cos(a) * 0.1, 1.25, Math.sin(a) * 0.1], 0.026, PALE, p)
      }
      k.add(new THREE.TorusGeometry(0.19, 0.022, 6, 16), PALE, 0, 0.82, 0, {...p, rx: PI / 2, line: 0.6})
      k.cyl(0.15, 0.15, 0.05, DARK, 0, 1.28, 0, {...p, seg: 14})
      k.cone(0.13, 0.12, DARK, 0, 1.56, 0, p)
    }, buoy)
    const blink = k.glow('#ff8a5c', 2)
    const full = blink.color.clone()
    k.cyl(0.085, 0.085, 0.19, blink, 0, 1.4, 0, {...p, outline: false, seg: 12})
    k.tick(time => {
      buoy.rotation.set(Math.sin(time * 0.6) * 0.07, 0, Math.sin(time * 0.47 + 2) * 0.08)
      buoy.position.y = SEA + Math.sin(time * 0.7 + 1) * 0.04
      blink.color.copy(full).multiplyScalar(0.45 + 0.55 * Math.max(0, Math.sin(time * 1.05)) ** 0.5)
    })

    // Lamps for the water to mirror. The windows' places follow from how `hut` builds them.
    const amber = rgb('#ff9f4a')
    const shines: Shine[] = huts
      .filter(([, , , , o]) => !o.dark)
      .map(([x, z, s, turn, o]) => {
        const ry = Math.atan2(-x, EYE_Z - z) + turn
        const [wx, wz] = [(o.wide ?? 2) * 0.2 * s, 0.61 * s]
        return {at: [x + Math.cos(ry) * wx + Math.sin(ry) * wz, SEA + 2.08 * s, z - Math.sin(ry) * wx + Math.cos(ry) * wz], wide: 0.42 * s, color: amber}
      })
    for (const s of [-1, 1]) shines.push({at: [s * 2.5, 1.6, -1.8], wide: 0.16, color: rgb('#8ff5e6')})
    shines.push({at: [-6.1, 0.87, -3.3], wide: 0.16, color: amber}, {at: [7.0, 0.9, -9.4], wide: 0.2, color: rgb('#ff7a50')})
    // The posts beside the seat get no foam: the deck hides it.
    const posts: Vec[] = []
    for (const x of [-2.5, 2.5]) for (let i = 1; i < 4; i++) posts.push([x, 1.6 - i * 1.7, 0.1])
    posts.push([-2.72, 0.42, 0.03], [-2.72, 0.86, 0.03], [7.0, -9.4, 0.46])
    for (const [x, z, s, turn, o] of huts.slice(0, 6)) {
      const ry = Math.atan2(-x, EYE_Z - z) + turn
      for (const sx of [-1, 1]) {
        const [px, pz] = [sx * ((o.wide ?? 2) / 2 + 0.15) * s, 0.85 * s]
        posts.push([x + Math.cos(ry) * px + Math.sin(ry) * pz, z - Math.sin(ry) * px + Math.cos(ry) * pz, 0.09 * s])
      }
    }
    water(k, shines, posts, [[-3.9, -6.3, 0.42], [-5.7, -5.2, 0.3], [-2.4, -8.2, 0.34], [4.3, -4.2, 0.42], [5.8, -2.9, 0.3], [2.6, -7.0, 0.32], [-5.6, 0.0, 0.36], [4.6, 0.3, 0.34]])

    // What each lamp throws on the things near it.
    for (const x of [-2.5, 2.5]) k.point('#7fe8dc', 8, x * 0.96, 1.6, -1.8, 0.9, {step: true})
    k.point(AMBER, 4, -4.2, 1.9, -9.6, 3, {step: true})

    // Sparks of plankton lifting off the water by the pier.
    k.particles(70, '#9ff5ee', 0.035, [0, 0.3, -3.5], [13, 1.6, 10], [0.02, 0.05, 0], {sway: 0.12, add: true, opacity: 0.75})
  },
}
