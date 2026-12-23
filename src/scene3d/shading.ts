// The drawing rules behind the cel look: small changes to three's own shaders,
// and the little pictures that particles are drawn with.

import * as THREE from 'three'

type Shader = {uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string}

/** Replaces one piece of a shader, and complains if a three.js update has moved it. */
const swap = (source: string, from: string, to: string): string => {
  if (!source.includes(from)) throw new Error(`three's shader no longer contains: ${from}`)
  return source.replace(from, () => to)
}

const chunk = THREE.ShaderChunk

// The shadow is handed to the banding step instead of dimming the light, so a
// cast shadow and a side facing away end in the same tone, not two or three.
const toonLighting = `float toonShadow = 1.0;\n${swap(
  chunk.lights_toon_pars_fragment,
  'getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color',
  'min( getGradientIrradiance( geometryNormal, directLight.direction ), vec3( toonShadow ) ) * directLight.color',
)}`

// The filtered shadow is a soft ramp a few texels wide. Cut it at the halfway
// line, one screen pixel wide, so its edge is as crisp as the bands.
const crispShadow = swap(
  chunk.shadowmap_pars_fragment,
  'return mix( 1.0, shadow, shadowIntensity );',
  `float edge = clamp( fwidth( shadow ), 0.02, 0.5 );
		return mix( 1.0, smoothstep( 0.5 - edge, 0.5 + edge, shadow ), shadowIntensity );`,
)

// Where a round surface turns away from the light, its own shadow starts as a ragged edge,
// because the shadow map is too coarse there. Every such surface is in shadow anyway, so
// draw that edge from its angle to the light instead, which is clean at any distance.
const turnedAway = `
float toonTurn( float facing, float shadowIntensity ) {
	float edge = clamp( fwidth( facing ), 0.001, 0.05 );
	return mix( 1.0, smoothstep( 0.08 - edge, 0.08 + edge, facing ), shadowIntensity );
}
`

let toonLights: string = chunk.lights_fragment_begin
for (const [light, info, map, coord] of [
  ['spotLight', 'getSpotLightInfo( spotLight, geometryPosition, directLight );', 'spotShadowMap', 'vSpotLightCoord'],
  ['directionalLight', 'getDirectionalLightInfo( directionalLight, directLight );', 'directionalShadowMap', 'vDirectionalShadowCoord'],
]) {
  // Lights without a shadow map must not inherit the last light's shadow.
  toonLights = swap(toonLights, info, `${info}\n\t\ttoonShadow = 1.0;`)
  toonLights = swap(
    toonLights,
    `directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( ${map}`,
    `float thrown = ( directLight.visible && receiveShadow ) ? getShadow( ${map}`,
  )
  toonLights = swap(
    toonLights,
    `${coord}[ i ] ) : 1.0;`,
    `${coord}[ i ] ) : 1.0;
		float turned = toonTurn( dot( geometryNormal, directLight.direction ), ${light}Shadow.shadowIntensity );
		toonShadow = receiveShadow ? min( thrown, turned ) : 1.0;`,
  )
}

/** Turns three's toon material into ours: one crisp shadow tone, and never brighter than full. */
export const celShade = (shader: Shader) => {
  let source = shader.fragmentShader
  source = swap(source, '#include <lights_toon_pars_fragment>', toonLighting + turnedAway)
  source = swap(source, '#include <shadowmap_pars_fragment>', crispShadow)
  source = swap(source, '#include <lights_fragment_begin>', toonLights)
  // However strong the lamp, the light a surface returns stops at 1. All three
  // channels shrink together, which keeps the hue. Only what a thing gives off
  // itself (emissive) may go past 1 and bloom.
  source = swap(
    source,
    'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
    `vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	lit /= max( 1.0, max( lit.r, max( lit.g, lit.b ) ) );
	vec3 outgoingLight = lit + totalEmissiveRadiance;`,
  )
  shader.fragmentShader = source
}

/**
 * Pushes the ink shell out along its `ink` attribute, measured in metres however the object is scaled.
 * The shell's depth is then drawn almost a line width nearer, so that a button half sunk in a coat keeps
 * its line instead of losing it inside the coat. The shell is a full line width behind the object, so it
 * can never come through to the front.
 */
export const inkShade = (width: number) => (shader: Shader) => {
  shader.uniforms.inkWidth = {value: width}
  shader.vertexShader = swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec4 ink;\nuniform float inkWidth;')
  shader.vertexShader = swap(
    shader.vertexShader,
    '#include <project_vertex>',
    `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	float push = length( ink.xyz );
	if ( push > 0.0 ) mvPosition.xyz += normalize( normalMatrix * ink.xyz ) * push * inkWidth;
	gl_Position = projectionMatrix * mvPosition;
	vec4 nearer = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - 0.9 * ink.w * inkWidth / length( mvPosition.xyz ) ), 1.0 );
	gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
  )
}

/** Draws each speck with its picture, turned by its own angle, and hides those right in front of the eye. */
export const speckShade = (shader: Shader) => {
  const shared = 'varying float vTurn;\nvarying float vNear;'
  shader.vertexShader = swap(shader.vertexShader, '#include <common>', `#include <common>\nattribute float turn;\n${shared}`)
  shader.vertexShader = swap(
    shader.vertexShader,
    '#include <fog_vertex>',
    `#include <fog_vertex>
	vTurn = turn;
	vNear = smoothstep( 0.9, 1.7, - mvPosition.z );
	if ( vNear <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );`,
  )
  shader.fragmentShader = swap(shader.fragmentShader, '#include <common>', `#include <common>\n${shared}`)
  shader.fragmentShader = swap(
    shader.fragmentShader,
    '#include <map_particle_fragment>',
    `vec2 at = gl_PointCoord - 0.5;
	at = mat2( cos( vTurn ), sin( vTurn ), - sin( vTurn ), cos( vTurn ) ) * at + 0.5;
	diffuseColor.a *= texture2D( map, vec2( at.x, 1.0 - at.y ) ).a * vNear;`,
  )
}

/** Dot: a speck with a soft rim. Puff: smoke or steam. Streak: rain. Petal: a leaf or petal that tumbles. */
export type Sprite = 'dot' | 'puff' | 'streak' | 'petal'

const sprites = new Map<Sprite, THREE.CanvasTexture>()

/** The picture for a kind of speck, painted once and shared by every scene. */
export const spriteMap = (kind: Sprite): THREE.CanvasTexture => {
  const made = sprites.get(kind)
  if (made) return made
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  const round = kind === 'dot' || kind === 'puff'
  const fill = round ? c.createRadialGradient(32, 32, 0, 32, 32, 31) : c.createLinearGradient(0, 1, 0, 63)
  const stops: Record<Sprite, [number, number][]> = {
    dot: [[0, 1], [0.6, 1], [1, 0]],
    puff: [[0, 0.9], [0.45, 0.5], [0.75, 0.15], [1, 0]],
    streak: [[0, 0], [0.7, 1], [1, 0]],
    petal: [[0, 1], [1, 1]],
  }
  for (const [at, alpha] of stops[kind]) fill.addColorStop(at, `rgba(255,255,255,${alpha})`)
  c.fillStyle = fill
  c.beginPath()
  if (kind === 'petal') {
    c.moveTo(32, 4)
    c.quadraticCurveTo(58, 30, 32, 60)
    c.quadraticCurveTo(12, 34, 32, 4)
  } else if (kind === 'streak') c.rect(30, 0, 4, 64)
  else c.rect(0, 0, 64, 64)
  c.fill()
  const map = new THREE.CanvasTexture(canvas)
  sprites.set(kind, map)
  return map
}
