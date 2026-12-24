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
    get: (_, name) => (name === 'createLinearGradient' || name === 'createRadialGradient' ? () => ({addColorStop() {}}) : () => {}),
    set: () => true,
  },
)
;(globalThis as Record<string, unknown>).document = {
  createElement: () => ({width: 0, height: 0, getContext: () => blank}),
}

const {Kit} = await import('../src/scene3d/kit.ts')
const {celShade, inkShade, speckShade, STEPPED} = await import('../src/scene3d/shading.ts')
const {SCENES} = await import('../src/scene3d/scenes.ts')
const {buildDealer, buildTable, CardLayer} = await import('../src/scene3d/set.ts')
const {CARD_D, CARD_W, CHIP_SPOTS, fan, HOLD, NEAR, RAIL, REST, TOP} = await import('../src/scene3d/layout.ts')
const {edgeOf} = await import('../src/scene3d/table.ts')

test('there are twenty scenes with distinct names', () => {
  assert.equal(SCENES.length, 20)
  assert.equal(new Set(SCENES.map(scene => scene.name)).size, 20)
})

// What a frame has to draw: each visible mesh, again if it casts a shadow, and each cloud of specks.
const weigh = (root: THREE.Object3D) => {
  let draws = 0
  let triangles = 0
  root.traverseVisible(object => {
    if ((object as THREE.Points).isPoints) draws++
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    // A mesh with several materials is drawn once for each group of faces.
    const parts = Array.isArray(mesh.material) ? mesh.geometry.groups.length : 1
    draws += mesh.castShadow ? parts * 2 : parts
    triangles += (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3
  })
  return {draws, triangles}
}

// The capture tool skips what is out of view and adds about a dozen draws for the glow, so
// this many counted here comes to roughly 600 drawn there.
const DRAW_BUDGET = 700
const weights: {name: string; draws: number}[] = []

test('every scene builds, animates and cleans up without bad numbers', () => {
  const rng = mulberry32(5)
  const round = startRound(makeRules(), newShoe(rng), rng)
  if (round.phase === 'player') act(round, {type: 'hit'}, rng)

  SCENES.forEach((def, index) => {
    const kit = new Kit(def, index + 1)
    buildTable(kit, def.table)
    buildDealer(kit, def.dealer)
    def.build(kit)
    const cards = new CardLayer(kit)
    cards.show(round)
    for (let frame = 0; frame < 240; frame++) kit.update(frame / 30, 1 / 30)

    kit.root.updateMatrixWorld(true)
    kit.root.traverse(object => {
      for (const value of object.matrixWorld.elements) {
        assert.ok(Number.isFinite(value), `${def.name}: an object has a broken position`)
      }
      const geometry = (object as THREE.Mesh).geometry
      const position = geometry?.attributes.position
      if (position) for (const value of position.array) assert.ok(Number.isFinite(value), `${def.name}: broken geometry`)
    })
    const {draws, triangles} = weigh(kit.root)
    weights.push({name: `${index + 1}. ${def.name}`, draws})
    assert.ok(triangles > 12_000, `${def.name} has only ${Math.round(triangles)} triangles`)
    cards.dispose()
    kit.dispose()
    assert.equal(kit.root.parent, null)
  })
})

test('every scene fits the draw budget', () => {
  assert.equal(weights.length, SCENES.length)
  const over = weights.filter(scene => scene.draws > DRAW_BUDGET)
  const list = over.map(scene => `  ${scene.name}: ${scene.draws}`).join('\n')
  assert.equal(over.length, 0, `over the budget of ${DRAW_BUDGET} draws (put fixed scenery inside k.batch):\n${list}`)
})

test('the table, the dealer and a long hand cost well under 100 draws', () => {
  const rng = mulberry32(7)
  const round = startRound(makeRules(), newShoe(rng), rng)
  const long = {
    ...round,
    phase: 'done' as const,
    dealer: Array.from({length: 6}, (_, id) => ({...round.dealer[0], id})),
    player: Array.from({length: 6}, (_, i) => ({...round.player[0], card: {...round.player[0].card, id: 10 + i}})),
  }
  SCENES.forEach((def, index) => {
    const kit = new Kit(def, index + 1)
    const before = weigh(kit.root).draws
    buildTable(kit, def.table)
    buildDealer(kit, def.dealer)
    const cards = new CardLayer(kit)
    cards.show(long)
    const draws = weigh(kit.root).draws - before
    assert.ok(draws < 85, `${def.name}: the set takes ${draws} draws`)
    cards.dispose()
    kit.dispose()
  })
})

test('every table reaches the player at the same place and hands its parts to the scene', () => {
  for (const shape of ['half', 'round', 'rect'] as const) {
    const kit = new Kit(SCENES[0], 1)
    buildTable(kit, {...SCENES[0].table, shape})
    buildDealer(kit, SCENES[0].dealer)
    assert.ok(kit.table && kit.dealer?.body && kit.dealer.head && kit.dealer.arms)
    kit.table.updateMatrixWorld(true)
    const near = new THREE.Box3().setFromObject(kit.table).max.z
    assert.ok(Math.abs(near - NEAR) < 0.03, `${shape}: the near edge is at ${near}`)
    kit.dispose()
  }
})

test('long hands stay clear of the chips and on the table', () => {
  const inside = (shape: 'half' | 'round' | 'rect', x: number, z: number) => {
    // Every table is convex, so a point is on the felt if it is inside each edge line.
    return edgeOf(shape).every(p => (x - p.x) * p.nx + (z - p.z) * p.nz <= -RAIL + 1e-6)
  }
  const chipsEnd = Math.max(...CHIP_SPOTS.map(([x]) => x)) + 0.05
  for (let count = 1; count <= 8; count++) {
    for (const {x, turn} of fan(count, 'player')) {
      const [w, d] = [CARD_W / 2, CARD_D / 2]
      for (const [cx, cz] of [[-w, -d], [w, -d], [w, d], [-w, d]]) {
        const px = x + cx * Math.cos(turn) + cz * Math.sin(turn)
        const pz = HOLD.player + Math.abs(x) * 0.03 - cx * Math.sin(turn) + cz * Math.cos(turn)
        assert.ok(px > chipsEnd, `${count} cards reach the chips`)
        for (const shape of ['half', 'round', 'rect'] as const) assert.ok(inside(shape, px, pz), `${count} cards leave the ${shape} table`)
      }
    }
    for (const {x} of fan(count, 'dealer')) assert.ok(Math.abs(x) + CARD_W / 2 <= REST.half, `${count} dealer cards hang off their rest`)
  }
  for (const [x, z] of CHIP_SPOTS) for (const shape of ['half', 'round', 'rect'] as const) assert.ok(inside(shape, x - 0.05, z + 0.05), `chips touch the ${shape} rail`)
})

test('every choice a scene can make for its dealer and table builds', () => {
  const base = SCENES[0]
  const dealers = [
    ...(['warm', 'grin', 'calm', 'stern', 'sly', 'weary'] as const).map(expression => ({expression})),
    ...(['vest', 'coat', 'robe'] as const).map(outfit => ({outfit})),
    ...(['bow', 'tie', 'scarf', 'none'] as const).map(neck => ({neck})),
    ...(['short', 'bob', 'curly', 'bun'] as const).map(hairStyle => ({hairStyle, hat: 'none' as const})),
    ...(['beard', 'moustache'] as const).map(facialHair => ({facialHair})),
    {fringe: false, mouth: '#8a5a4a', tie: '#203050', neck: 'tie' as const},
    {head: 'lantern' as const, flame: 1.9},
    {hat: 'hood' as const, hem: '#d9a83c', outfit: 'robe' as const},
    ...(['none', 'top', 'visor', 'straw', 'hood', 'leaf', 'cap', 'halo'] as const).flatMap(hat =>
      (['human', 'robot', 'mask', 'lantern', 'diver'] as const).map(head => ({hat, head})),
    ),
  ]
  for (const choice of dealers) {
    const kit = new Kit(base, 1)
    buildDealer(kit, {...base.dealer, ...choice})
    for (let frame = 0; frame < 30; frame++) kit.update(frame / 3, 1 / 3)
    kit.root.updateMatrixWorld(true)
    kit.root.traverse(object => {
      const {position, normal, ink} = (object as THREE.Mesh).geometry?.attributes ?? {}
      for (const attribute of [position, normal, ink]) {
        if (attribute) for (const value of attribute.array) assert.ok(Number.isFinite(value), `${JSON.stringify(choice)}: broken geometry`)
      }
    })
    const top = new THREE.Box3().setFromObject(kit.dealer!.head).max.y
    assert.ok(top < 2.06, `${JSON.stringify(choice)}: the headgear reaches ${top}, out of the resting view`)
    kit.dispose()
  }
  const kit = new Kit({...base, cardArt: c => c.fillRect(0, 0, 9, 9)}, 1)
  let painted = false
  buildTable(kit, {...base.table, studs: '#ffcc66', words: ['ONE', 'TWO'], chips: ['#fff', '#000'], paint: () => (painted = true)})
  assert.ok(painted && kit.table!.position.y === 0 && TOP > 0)
  kit.dispose()
})

test("a robe's forearm comes out of the middle of an open cuff", () => {
  const kit = new Kit(SCENES[0], 1)
  buildDealer(kit, {...SCENES[0].dealer, outfit: 'robe', gloves: '#00ff00', cloth: '#ff0000'})
  const {arms} = kit.dealer!
  const near = (color: string) => {
    let most = -Infinity
    const piece = arms.children.filter(child => (child as THREE.Mesh).material === kit.mat(color)) as THREE.Mesh[]
    assert.ok(piece.length > 0)
    for (const {geometry} of piece) {
      const {position} = geometry.attributes
      for (let i = 0; i < position.count; i++) most = Math.max(most, position.getZ(i))
    }
    return most
  }
  // The sleeve is cut off behind the opening, which is at about z 0.71, and nothing of it shows there.
  assert.ok(near('#ff0000') < 0.68, 'the end of the sleeve shows inside the cuff')
  const ray = new THREE.Raycaster(new THREE.Vector3(0.441, 0.9, 3), new THREE.Vector3(0, 0, -1))
  arms.updateMatrixWorld(true)
  const hit = ray.intersectObjects(arms.children.filter(child => (child as THREE.Mesh).material !== kit.ink))[0]
  assert.equal((hit.object as THREE.Mesh).material, kit.mat('#00ff00'), 'the middle of the cuff is not the forearm')
  kit.dispose()
})

/** What is drawn inside a group right now, and the space it fills. */
const drawnIn = (group: THREE.Object3D) => {
  const meshes: THREE.Mesh[] = []
  const space = new THREE.Box3()
  group.updateWorldMatrix(true, true)
  group.traverseVisible(object => {
    if (!(object as THREE.Mesh).isMesh) return
    meshes.push(object as THREE.Mesh)
    space.expandByObject(object, true)
  })
  return {meshes, size: space.getSize(new THREE.Vector3()), space}
}

test('every dealer blinks with both eyes', () => {
  for (const head of ['human', 'robot', 'mask', 'lantern', 'diver'] as const) {
    const kit = new Kit(SCENES[0], 1)
    buildDealer(kit, {...SCENES[0].dealer, head, hat: 'none', eye: '#12ab34'})
    const {eyes} = kit.dealer!
    // The first blink is at its deepest 2.1 seconds in.
    kit.update(1, 0)
    const open = drawnIn(eyes)
    assert.ok(open.meshes.length > 0, `${head}: the eyes are drawn somewhere else`)
    assert.ok(open.space.min.x < -0.03 && open.space.max.x > 0.03, `${head}: an eye is missing`)
    kit.update(2.1, 0)
    const shut = drawnIn(eyes)
    assert.ok(shut.meshes.length > 0, `${head}: nothing is left of the shut eyes`)
    assert.ok(shut.size.y < open.size.y * 0.6, `${head}: the eyes stay open`)
    // Nothing in the head outside the group may still show the open eye.
    if (head === 'human') {
      const iris = kit.mat('#12ab34')
      kit.dealer!.head.traverseVisible(object => assert.notEqual((object as THREE.Mesh).material, iris, 'an iris shows through the shut lid'))
    }
    kit.update(3, 0)
    assert.ok(drawnIn(eyes).size.y > open.size.y * 0.95, `${head}: the eyes do not open again`)
    kit.dispose()
  }
})

test('whatever moves while the dealer waits carries something you can see', () => {
  for (const head of ['human', 'robot', 'mask', 'lantern', 'diver'] as const) {
    const kit = new Kit(SCENES[0], 1)
    buildDealer(kit, {...SCENES[0].dealer, head, hat: 'none'})
    const {body, arms} = kit.dealer!
    const places = new Map<THREE.Object3D, THREE.Matrix4>()
    const moved = new Set<THREE.Object3D>()
    for (let time = 0; time < 8; time += 0.05) {
      kit.update(time, 0.05)
      for (const part of [body, arms]) {
        part.traverse(object => {
          object.updateMatrix()
          const last = places.get(object)
          if (last && !last.equals(object.matrix)) moved.add(object)
          places.set(object, object.matrix.clone())
        })
      }
    }
    for (const part of moved) {
      part.traverse(object => (object.visible = true))
      assert.ok(drawnIn(part).meshes.length > 0, `${head}: a part moves with nothing in it`)
    }
    assert.ok([...moved].some(part => part.parent === arms), `${head}: no finger taps`)
    // The body, the head and at least one part of the eyes.
    assert.ok([...moved].filter(part => part.parent !== arms).length >= 3, `${head}: something keeps still`)
    kit.dispose()
  }
})

const emptyKit = () => {
  const kit = new Kit(SCENES[0], 1)
  const before = kit.root.children.length
  return {kit, added: () => kit.root.children.slice(before) as THREE.Mesh[]}
}

test('a batch merges fixed scenery without moving it', () => {
  const {kit, added} = emptyKit()
  const group = new THREE.Group()
  group.position.set(3, 1, 0)
  group.rotation.y = 1
  kit.root.add(group)
  const lamp = new THREE.PointLight()
  const expected = new THREE.Box3()
  kit.batch(() => {
    const wide = kit.box(1, 1, 1, '#ff0000', 0, 0, 0, {parent: group})
    wide.scale.set(-3, 1, 1)
    kit.add(new THREE.DodecahedronGeometry(1, 0), '#ff0000', 5, 0, 0) // has no index, unlike a box
    kit.ball(1, kit.glow('#00ff00', 2), -4, 0, 0)
    kit.ball(1, kit.glow('#00ff00', 2), -4, 3, 0)
    kit.box(1, 1, 1, '#ff0000', 0, 2, 0, {parent: wide}).add(lamp)
    kit.box(1, 1, 1, kit.glow('#ffffff', 1, {opacity: 0.5}), 0, 0, 9)
    kit.root.updateMatrixWorld(true)
    for (const mesh of [...group.children, ...added().slice(1)]) expected.expandByObject(mesh, true)
  })
  kit.root.updateMatrixWorld(true)
  const meshes = added().filter(object => object.isMesh)
  // Red, green, their ink, and the see-through box left on its own.
  assert.equal(meshes.length, 4)
  const found = new THREE.Box3()
  for (const mesh of meshes) found.expandByObject(mesh, true)
  assert.ok(found.min.distanceTo(expected.min) < 1e-4 && found.max.distanceTo(expected.max) < 1e-4, 'the merged shapes moved')
  // A light hung on a merged piece stays where it was.
  const spot = lamp.getWorldPosition(new THREE.Vector3())
  const wanted = new THREE.Vector3(0, 2, 0).applyEuler(group.rotation).add(group.position)
  assert.ok(spot.distanceTo(wanted) < 1e-4, 'the light moved')
  // The mirrored box must still face outwards.
  const red = meshes.find(mesh => mesh.material === kit.mat('#ff0000'))!
  const {position, normal} = red.geometry.attributes
  const index = red.geometry.index!
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i))
  for (let i = 0; i < index.count; i += 3) {
    const face = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2)).getNormal(new THREE.Vector3())
    assert.ok(face.dot(new THREE.Vector3().fromBufferAttribute(normal, index.getX(i))) > 0, 'a face is inside out')
  }
  kit.dispose()
})

test('a moving part keeps its own batch inside a bigger one', () => {
  const {kit, added} = emptyKit()
  const wheel = new THREE.Group()
  kit.root.add(wheel)
  kit.batch(() => {
    kit.box(1, 1, 1, '#ff0000', 0, 0, 0)
    kit.batch(() => {
      for (let i = 0; i < 3; i++) kit.box(1, 1, 1, '#ff0000', i, 0, 0, {parent: wheel})
    }, wheel)
    kit.batch(() => kit.box(1, 1, 1, '#ff0000', 5, 0, 0))
  })
  assert.equal(wheel.children.length, 2)
  assert.equal(added().length, 3)
  kit.dispose()
})

test('outline shells stay closed at hard corners, one full line width out', () => {
  const {kit} = emptyKit()
  const shapes = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(1, 1, 0.2, 16)]
  for (const shape of shapes) {
    const {position, ink} = kit.outline(shape, 0.5).geometry.attributes
    const {normal} = shape.attributes
    const pushes = new Map<string, THREE.Vector3>()
    for (let i = 0; i < position.count; i++) {
      const at = new THREE.Vector3().fromBufferAttribute(position, i).toArray().map(value => value.toFixed(4) + 0).join()
      const key = at.replaceAll('-0.00000', '0.00000')
      const push = new THREE.Vector3().fromBufferAttribute(ink, i)
      const same = pushes.get(key) ?? push
      pushes.set(key, same)
      assert.ok(push.distanceTo(same) < 1e-5, 'a corner comes apart')
      const out = push.dot(new THREE.Vector3().fromBufferAttribute(normal, i))
      assert.ok(Math.abs(out - 0.5) < 0.02, `a face moves out ${out} line widths, not 0.5`)
    }
  }
  kit.dispose()
})

test("our changes to three's shaders still fit this version of three", () => {
  const shader = (lib: {vertexShader: string; fragmentShader: string}) => ({uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader})
  // Each throws if the piece it replaces is not there.
  celShade(shader(THREE.ShaderLib.toon))
  inkShade(0.01)(shader(THREE.ShaderLib.basic))
  speckShade(shader(THREE.ShaderLib.points))
})

const celSource = () => {
  const shader = {uniforms: {}, vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: THREE.ShaderLib.toon.fragmentShader}
  celShade(shader)
  return shader.fragmentShader
}

test('the line that scenes hang their own light on is still in the cel shader', () => {
  // The Undersea Dome adds its ripples by replacing exactly this text.
  assert.equal(celSource().split('lit /= max( 1.0,').length, 2)
})

test('any number of lights can cast shadows', () => {
  // Three writes out the body of a light loop once for each light, all in one scope, so a name
  // declared there outside braces would be declared twice and the shader would not compile.
  const loops = [...celSource().matchAll(/#pragma unroll_loop_start\s+for[^{]*\{([\s\S]+?)\}\s+#pragma unroll_loop_end/g)]
  const lit = loops.filter(([, body]) => body.includes('toonShadow'))
  assert.equal(lit.length, 2, 'spots and suns both set the shadow')
  for (const [, body] of lit) {
    let open = body
    while (/\{[^{}]*\}/.test(open)) open = open.replace(/\{[^{}]*\}/g, '')
    assert.ok(!/[{}]/.test(open), 'the braces do not match')
    assert.doesNotMatch(open, /\b(float|vec[234]|bool|int)\s+\w+\s*=/)
  }
})

test('a lamp is stepped only where a scene asks for it', () => {
  const lamp = {...SCENES[0], key: {color: '#ffffff', power: 8, pos: [0, 2.8, -0.5] as [number, number, number], spot: true}}
  const kit = new Kit(lamp, 1)
  const smooth = kit.keyLight as THREE.SpotLight
  assert.ok(kit.point('#ffffff', 1, 0, 1, 0).decay > 0 && smooth.decay > 0)
  const pool = kit.point('#ffffff', 2, 0, 1, 0, 1.5, {step: true})
  assert.deepEqual([pool.decay, pool.intensity, pool.distance], [STEPPED, 2, 1.5])
  const stepped = new Kit({...lamp, key: {...lamp.key, step: true, reach: 6}}, 1)
  const key = stepped.keyLight as THREE.SpotLight
  assert.deepEqual([key.decay, key.distance], [STEPPED, 6])
  // The table, two metres below, stays as bright as the fading lamp makes it.
  assert.ok(Math.abs(key.intensity - 8 / 2 ** smooth.decay) < 1e-6)
  kit.dispose()
  stepped.dispose()
})

test('shadows start close enough to join what casts them', () => {
  for (const def of SCENES) {
    const kit = new Kit(def, 1)
    // A stack of chips is a few centimetres high; an offset near that size leaves a lit gap beside it.
    const {normalBias} = kit.keyLight.shadow
    assert.ok(normalBias > 0 && normalBias < 0.02, `${def.name}: shadows start ${normalBias} m off`)
    kit.dispose()
  }
})

test('a foot closes the ink line under a thing at no extra draw', () => {
  const {kit, added} = emptyKit()
  const line = kit.def.outline[1]
  const size = (mesh: THREE.Mesh) => new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3())
  const box = size(kit.foot([0.4, 0.2], 1, 0.8, 0))
  assert.ok(Math.abs(box.x - 0.4 - line * 2) < 1e-6 && Math.abs(box.z - 0.2 - line * 2) < 1e-6)
  assert.ok(Math.abs(size(kit.foot(0.1, 0, 0.8, 0, {line: 0.5})).x - 0.2 - line) < 1e-3)
  const before = added().length
  kit.batch(() => {
    for (let i = 0; i < 5; i++) kit.foot(0.1, i, 0.8, 0)
    kit.foot([0.4, 0.2], 0, 0.8, 1)
  })
  assert.equal(added().length, before + 1)
  kit.dispose()
})
