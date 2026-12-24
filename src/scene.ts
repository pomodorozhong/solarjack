// The 3D prototype: the table seen from the player's seat, in twenty settings.

import './style.css'
import * as THREE from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {dealerScore, handScore} from './lib/blackjack/engine.ts'
import {Kit} from './scene3d/kit.ts'
import {SCENES} from './scene3d/scenes.ts'
import {buildDealer, buildTable, CardLayer} from './scene3d/set.ts'
import {resultText} from './ui/dom.ts'
import {deal, newSession, play, PRESETS} from './ui/session.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const canvas = $<HTMLCanvasElement>('view')
const renderer = new THREE.WebGLRenderer({canvas, antialias: true})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping

const scene = new THREE.Scene()
// The player's eyes: seated right at the table, looking slightly down across it at the dealer.
// Every table has its near edge in the same place, so at rest its rail runs along the bottom of
// the frame just above the buttons, and the tallest hat still has air above it.
const EYE = new THREE.Vector3(0, 1.4, 1.31)
const REST_PITCH = -0.24
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 200)
camera.position.copy(EYE)

// Render into a multisampled buffer so outlines stay smooth through the glow pass.
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType, samples: 4}),
)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.6, 0.9)
// Judge brightness by the strongest channel, not by how light the colour looks, or a deep
// red or blue lamp would never bloom. Only the part above the threshold blooms, so a brighter
// lamp glows more, and a lit surface seen through a faint light beam does not flare.
bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader
  .replace('luminance( texel.xyz )', 'max( texel.r, max( texel.g, texel.b ) )')
  .replace(/float alpha = [^;]*;/, 'float alpha = max( 0.0, v - luminosityThreshold ) / max( v, 0.001 );')
composer.addPass(bloom)
composer.addPass(new OutputPass())

const session = newSession(PRESETS[0].rules)
deal(session)

let kit: Kit | null = null
let cards: CardLayer | null = null
let current = 0

const showHand = () => {
  const {round} = session
  cards?.show(round)
  const over = !round || round.phase === 'done'
  $<HTMLButtonElement>('hit').disabled = over || handScore(round.player).total > 21
  $<HTMLButtonElement>('stand').disabled = over
  $('deal').hidden = !over
  // The result needs the hint's room, unless the window is wide enough for both.
  $('hint').classList.toggle('lg:block', !over)
  if (!round) return
  const you = handScore(round.player).total
  const dealer = over ? dealerScore(round.dealer).total : `${dealerScore([round.dealer[0]]).total} showing`
  $('hand').textContent = `You ${you} · Dealer ${dealer}${round.result ? ` · ${resultText(round.result)}` : ''}`
}

const load = (index: number) => {
  current = (index + SCENES.length) % SCENES.length
  const def = SCENES[current]
  cards?.dispose()
  kit?.dispose()

  kit = new Kit(def, current + 1)
  scene.add(kit.root)
  scene.fog = new THREE.FogExp2(def.fog[0], def.fog[1])
  renderer.toneMappingExposure = def.exposure
  ;[bloom.strength, bloom.radius] = def.bloom
  // Lit surfaces stop at 1, so only things that give off light can pass this.
  bloom.threshold = Math.max(1, def.bloom[2])
  buildTable(kit, def.table)
  buildDealer(kit, def.dealer)
  def.build(kit)
  cards = new CardLayer(kit)
  showHand()

  $('scene-number').textContent = `${current + 1}`
  $('scene-name').textContent = def.name
  $('scene-mood').textContent = def.mood
  $<HTMLSelectElement>('scene-select').value = `${current}`
  history.replaceState(null, '', `#${current + 1}`)
}

// --- Controls --------------------------------------------------------------

const select = $<HTMLSelectElement>('scene-select')
SCENES.forEach((def, index) => select.append(new Option(`${index + 1}. ${def.name}`, `${index}`)))
select.addEventListener('change', () => load(Number(select.value)))
$('scene-count').textContent = `${SCENES.length}`
$('prev').addEventListener('click', () => load(current - 1))
$('next').addEventListener('click', () => load(current + 1))
window.addEventListener('keydown', event => {
  if (event.target instanceof HTMLSelectElement) return
  if (event.key === 'ArrowLeft') load(current - 1)
  if (event.key === 'ArrowRight') load(current + 1)
})
$('hit').addEventListener('click', () => (play(session, {type: 'hit'}), showHand()))
$('stand').addEventListener('click', () => (play(session, {type: 'stand'}), showHand()))
$('deal').addEventListener('click', () => (deal(session), showHand()))

// The player stays seated; the pointer only turns their head.
const look = {x: 0, y: 0}
const aim = {x: 0, y: 0}
window.addEventListener('pointermove', event => {
  aim.x = (event.clientX / window.innerWidth) * 2 - 1
  aim.y = (event.clientY / window.innerHeight) * 2 - 1
})

const resize = () => {
  const width = window.innerWidth
  const height = window.innerHeight
  renderer.setSize(width, height, false)
  composer.setSize(width, height)
  camera.aspect = width / height
  // A narrow screen gets a wider view so the table still fits.
  camera.fov = THREE.MathUtils.clamp(58 + (1.4 - camera.aspect) * 33, 58, 78)
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()

const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1)
  const time = clock.elapsedTime
  look.x += (aim.x - look.x) * Math.min(1, delta * 4)
  look.y += (aim.y - look.y) * Math.min(1, delta * 4)
  // A slight sway, as if breathing, then the head turn on top.
  camera.position.set(EYE.x + Math.sin(time * 0.5) * 0.008, EYE.y + Math.sin(time * 1.1) * 0.006, EYE.z)
  camera.rotation.set(REST_PITCH - look.y * 0.32, -look.x * 0.7, 0, 'YXZ')
  kit?.update(time, delta)
  composer.render(delta)
})

const fromHash = Number(location.hash.slice(1))
load(Number.isInteger(fromHash) && fromHash >= 1 && fromHash <= SCENES.length ? fromHash - 1 : 0)
