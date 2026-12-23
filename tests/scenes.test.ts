import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {mulberry32} from '../src/lib/blackjack/cards.ts'
import {act, newShoe, startRound} from '../src/lib/blackjack/engine.ts'
import {makeRules} from '../src/lib/blackjack/rules.ts'

// The scenes draw textures on a canvas. Node has none, so give them a blank one.
const blank = new Proxy(
  {},
  {
    get: (_, name) => (name === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}),
    set: () => true,
  },
)
;(globalThis as Record<string, unknown>).document = {
  createElement: () => ({width: 0, height: 0, getContext: () => blank}),
}

const {Kit} = await import('../src/scene3d/kit.ts')
const {SCENES} = await import('../src/scene3d/scenes.ts')
const {buildDealer, buildTable, CardLayer} = await import('../src/scene3d/set.ts')

test('there are twenty scenes with distinct names', () => {
  assert.equal(SCENES.length, 20)
  assert.equal(new Set(SCENES.map(scene => scene.name)).size, 20)
})

test('every scene builds, animates and cleans up without bad numbers', () => {
  const rng = mulberry32(5)
  const round = startRound(makeRules(), newShoe(rng), rng)
  if (round.phase === 'player') act(round, {type: 'hit'}, rng)

  SCENES.forEach((def, index) => {
    const kit = new Kit(def, index + 1)
    buildTable(kit, def.table)
    buildDealer(kit, def.dealer)
    def.build(kit)
    const cards = new CardLayer(kit, def.cardBack)
    cards.show(round)
    for (let frame = 0; frame < 240; frame++) kit.update(frame / 30, 1 / 30)

    let meshes = 0
    kit.root.updateMatrixWorld(true)
    kit.root.traverse(object => {
      if ((object as THREE.Mesh).isMesh) meshes++
      for (const value of object.matrixWorld.elements) {
        assert.ok(Number.isFinite(value), `${def.name}: an object has a broken position`)
      }
      const geometry = (object as THREE.Mesh).geometry
      const position = geometry?.attributes.position
      if (position) for (const value of position.array) assert.ok(Number.isFinite(value), `${def.name}: broken geometry`)
    })
    assert.ok(meshes > 150, `${def.name} has only ${meshes} meshes`)
    cards.dispose()
    kit.dispose()
    assert.equal(kit.root.parent, null)
  })
})
