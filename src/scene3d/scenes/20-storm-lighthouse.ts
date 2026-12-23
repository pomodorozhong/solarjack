import * as THREE from 'three'
import type {SceneDef} from '../kit.ts'
import {PI, base, ground, rock} from './props.ts'

export const stormLighthouse: SceneDef = {
  ...base,
  name: 'Storm Lighthouse',
  mood: 'The lamp room in a gale. Black sea, a sweeping beam, lightning.',
  sky: ['#04060a', '#101926', '#1c2b3a'],
  fog: ['#101a24', 0.04],
  hemi: ['#506680', '#0a1016', 0.75],
  key: {color: '#a8c0e0', power: 1.2, pos: [-5, 6, -4]},
  bloom: [1.0, 0.8, 0.75],
  floor: 0.12,
  outline: ['#020406', 0.013],
  table: {shape: 'round', felt: '#1f3a4a', rim: '#b08a3a', leg: '#3a4048', line: '#f2e2a0'},
  dealer: {head: 'lantern', hat: 'cap', skin: '#3a3a3a', cloth: '#d9b93a', accent: '#1f2a3a', hair: '#111', eye: '#fff0b0'},
  cardBack: '#1f3a4a',
  build: k => {
    k.cyl(5, 5, 0.2, '#3a4048', 0, -0.1, -1, {seg: 16, outline: false})
    k.add(new THREE.RingGeometry(4.3, 4.4, 48), k.mat('#b08a3a'), 0, 0.006, -1, {rx: -PI / 2, outline: false, cast: false})
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2
      const x = Math.cos(a) * 4.8
      const z = -1 + Math.sin(a) * 4.8
      k.rbox(0.12, 4.2, 0.12, '#2a3038', x, 2.1, z)
      k.rbox(0.07, 1, 0.07, '#b08a3a', Math.cos(a + 0.196) * 4.8, 0.5, -1 + Math.sin(a + 0.196) * 4.8)
    }
    k.add(new THREE.TorusGeometry(4.8, 0.07, 6, 48), '#b08a3a', 0, 1, -1, {rx: PI / 2})
    k.add(new THREE.TorusGeometry(4.8, 0.12, 6, 48), '#2a3038', 0, 4.2, -1, {rx: PI / 2})
    k.cone(5.4, 2.2, '#2a3038', 0, 5.3, -1, {seg: 16, outline: false, cast: false})
    // The lamp, with a beam that sweeps round.
    k.cyl(0.5, 0.7, 1.1, '#2a3038', 0, 0.55, -3.6, {seg: 12})
    k.cyl(0.42, 0.42, 1, k.glow('#fff0b0', 3.2), 0, 1.8, -3.6, {seg: 12, outline: false, cast: false})
    k.cyl(0.5, 0.5, 0.12, '#b08a3a', 0, 1.26, -3.6, {seg: 12})
    k.cyl(0.5, 0.3, 0.3, '#b08a3a', 0, 2.44, -3.6, {seg: 12})
    const lamp = k.point('#fff0b0', 10, 0, 1.8, -3.6, 12)
    const sweep = new THREE.Group()
    sweep.position.set(0, 1.8, -3.6)
    k.root.add(sweep)
    for (const side of [-1, 1]) k.shaft(side * 15, 15, 0, 3.6, 30, '#fff0b0', 0.1, {parent: sweep, rz: side * (PI / 2)})
    k.tick((time, delta) => {
      sweep.rotation.y += delta * 0.7
      lamp.intensity = 10 + Math.sin(time * 0.7 * 2) * 3
    })
    const sea = ground(k, k.mat('#0c1820', {emissive: '#0a1420', power: 0.4}), -14)
    k.tick(time => (sea.position.y = -14 + Math.sin(time * 0.9) * 0.5))
    for (let i = 0; i < 14; i++) rock(k, (k.rand() - 0.5) * 60, -13, -20 - k.rand() * 30, 2 + k.rand() * 4, '#141c22')
    // Lightning: a hard white flash from outside every few seconds.
    const flash = new THREE.DirectionalLight('#dfe8ff', 0)
    flash.position.set(8, 9, -14)
    k.root.add(flash)
    const bolt = k.add(new THREE.PlaneGeometry(0.5, 30), k.glow('#f0f4ff', 6, {fog: false}), 16, 8, -55, {rz: 0.12, outline: false, cast: false})
    let strike = 3
    k.tick(time => {
      if (time > strike + 0.25) strike = time + 3 + k.rand() * 6
      const lit = time >= strike ? (Math.sin(time * 60) > 0 ? 1 : 0.4) : 0
      flash.intensity = lit * 7
      bolt.visible = lit > 0
    })
    k.particles(1500, '#b8c8d8', 0.04, [0, 3, -9], [34, 12, 16], [-5, -13, 0], {opacity: 0.5})
    k.particles(200, '#d8e2ea', 0.3, [0, -1, -12], [40, 4, 10], [-2, 0.3, 0], {sway: 0.5, opacity: 0.08})
  },
}
