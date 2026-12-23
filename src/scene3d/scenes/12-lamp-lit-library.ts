import * as THREE from 'three'
import type {Col, SceneDef} from '../kit.ts'
import {PI, base, ground, shelf} from './props.ts'

export const lampLitLibrary: SceneDef = {
  ...base,
  name: 'Lamp-lit Library',
  mood: 'A reading room after closing. Hushed, dusty, scholarly.',
  sky: ['#14100a', '#1e160e', '#2a1e12'],
  fog: ['#1e160e', 0.03],
  hemi: ['#74593a', '#1c140c', 0.8],
  key: {color: '#ffe2a8', power: 30, pos: [0.9, 2.5, 0.6], spot: true},
  bloom: [0.55, 0.6, 0.85],
  floor: 0.16,
  table: {shape: 'rect', felt: '#1f5a3a', rim: '#4a2e1c', leg: '#3a2416', line: '#d9b44a'},
  dealer: {head: 'human', hat: 'top', skin: '#d8a882', cloth: '#2a2a3a', accent: '#7a2a2a', hair: '#1a1a22', eye: '#1a1a22'},
  cardBack: '#1f5a3a',
  build: k => {
    ground(k, '#3a2a1c')
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      if ((i + j) % 2) k.box(1.2, 0.01, 1.2, '#5a4630', -4.2 + i * 1.2, 0.006, -6 + j * 1.2, {outline: false, cast: false})
    }
    const books: Col[] = ['#7a2a2a', '#2a4a6a', '#2f5a3a', '#8a6a2a', '#4a2a5a', '#c9b48a', '#3a3a3a']
    for (let row = 0; row < 8; row++) {
      const y = 0.3 + row * 0.56
      shelf(k, -2.9, y, -4.6, 3.4, 0, '#4a2e1c', books)
      shelf(k, 2.9, y, -4.6, 3.4, 0, '#4a2e1c', books)
      if (row < 6) {
        shelf(k, -4.7, y, -1.6, 5.4, PI / 2, '#4a2e1c', books)
        shelf(k, 4.7, y, -1.6, 5.4, -PI / 2, '#4a2e1c', books)
      }
    }
    for (const x of [-4.7, -1.15, 1.15, 4.7]) k.rbox(0.18, 4.8, 0.4, '#3a2416', x, 2.4, -4.6)
    // A tall arched window between the shelves, with moonlight coming through.
    k.box(1.9, 3.4, 0.05, k.glow('#8fa8d8', 1.3), 0, 2.2, -4.85, {outline: false, cast: false})
    k.add(new THREE.CircleGeometry(0.95, 20, 0, PI), k.glow('#8fa8d8', 1.3), 0, 3.9, -4.85, {outline: false, cast: false})
    k.rbox(0.07, 4.4, 0.07, '#3a2416', 0, 2.6, -4.78)
    for (let i = 0; i < 3; i++) k.rbox(1.9, 0.07, 0.07, '#3a2416', 0, 1.3 + i * 1.1, -4.78)
    k.shaft(0, 4.4, -2.4, 1.6, 4.6, '#a8c0f0', 0.07, {rx: 0.5})
    k.point('#8fa8d8', 6, 0, 2.4, -3.8, 7)
    // The banker's lamp on the table and a ladder against the shelves.
    k.cyl(0.07, 0.09, 0.02, '#b08a3a', 0.95, 0.81, -0.75, {seg: 12})
    k.cyl(0.012, 0.012, 0.26, '#b08a3a', 0.95, 0.94, -0.75, {seg: 6})
    k.add(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 12, 1, false, 0, PI), k.mat('#1f7a4a', {emissive: '#1f9a5a', power: 0.9}), 0.95, 1.08, -0.75, {rz: PI / 2, ry: PI})
    k.point('#d8ffc0', 2.2, 0.95, 1, -0.7, 3)
    for (const dx of [-0.25, 0.25]) k.rbox(0.05, 4.2, 0.05, '#6a4a2e', 3.3 + dx, 2, -4.1, {rx: 0.16})
    for (let i = 0; i < 9; i++) k.rbox(0.5, 0.04, 0.05, '#6a4a2e', 3.3, 0.4 + i * 0.42, -3.82 - i * 0.068)
    k.cyl(0.03, 0.2, 0.9, '#3a2416', -3.6, 0.45, -3.4, {seg: 8})
    k.ball(0.34, '#3f7a8a', -3.6, 1.2, -3.4)
    k.add(new THREE.TorusGeometry(0.38, 0.015, 6, 24), '#b08a3a', -3.6, 1.2, -3.4, {rx: 0.4})
    k.particles(160, '#fff0c8', 0.025, [0, 2.4, -2.6], [2.4, 4, 3.4], [0.01, -0.015, 0.01], {sway: 0.04, add: true, opacity: 0.8})
  },
}
