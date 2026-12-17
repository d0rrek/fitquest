import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AvatarParams } from '../lib/gamification';
import type { AvatarLook } from '../types';


const ACCENT = new THREE.Color('#c6ff3a');
const CYAN = new THREE.Color('#2ee6d6');
const GOLD = new THREE.Color('#ffc94a');

interface Rig {
  root: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Mesh;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  cape?: THREE.Mesh;
  halo?: THREE.Mesh;
  auraRings: THREE.Mesh[];
  particles?: THREE.Points;
  pillar?: THREE.Mesh;
  base: { spineLean: number; headLean: number; armOut: number };
}

function std(color: THREE.ColorRepresentation, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts });
}

function capsule(radius: number, length: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 14), mat);
  m.castShadow = true;
  return m;
}

function gradientTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0.55)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Kopf-Mittelpunkt (Schädel) relativ zur Kopf-Gruppe und Schädel-Skalierung. */
const SKULL_Y = 0.12;
const SKULL_SCALE = new THREE.Vector3(0.95, 1.08, 1);

function add(parent: THREE.Object3D, mesh: THREE.Mesh, x = 0, y = 0, z = 0) {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function buildFace(head: THREE.Group, look: AvatarLook, skin: THREE.Material) {
  const white = std('#f4f1ea', { roughness: 0.3 });
  const iris = std(look.eyeColor, { roughness: 0.3 });
  const dark = new THREE.MeshBasicMaterial({ color: '#0b0c0e' });
  for (const x of [-0.055, 0.055]) {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), white), x, 0.13, 0.142).scale.set(1, 0.9, 0.55);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 8), iris), x, 0.13, 0.152).scale.set(1, 1, 0.45);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 6), dark), x, 0.13, 0.1575).scale.set(1, 1, 0.4);
    // Augenbrauen in Haarfarbe
    const brow = add(head, new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.009, 0.012), std(look.hairColor, { roughness: 0.9 })), x, 0.163, 0.15);
    brow.rotation.z = x > 0 ? -0.12 : 0.12;
    brow.rotation.y = x > 0 ? 0.25 : -0.25;
  }
  // Nase
  add(head, new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), skin), 0, 0.098, 0.163).scale.set(0.8, 1.05, 0.9);
  // Mund (leichtes Lächeln)
  const arc = Math.PI * 0.55;
  const mouthZ = look.beard === 'voll' ? 0.183 : look.beard === 'kurz' ? 0.172 : look.beard === 'stoppeln' ? 0.164 : 0.149;
  const mouth = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0045, 6, 14, arc), std('#7a3b34', { roughness: 0.6 })), 0, 0.075, mouthZ);
  mouth.rotation.z = Math.PI + (Math.PI - arc) / 2;
  // Ohren
  for (const x of [-1, 1]) add(head, new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), skin), x * 0.15, 0.115, 0).scale.set(0.45, 1, 0.75);
}

/** Kugelschale um den Schädel (für Haare/Bart). theta: 0 = oben. phi: 0..π = vordere Hälfte. */
function shell(radius: number, mat: THREE.Material, thetaStart: number, thetaLength: number, phiStart = 0, phiLength = Math.PI * 2) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 18, phiStart, phiLength, thetaStart, thetaLength), mat);
  m.position.y = SKULL_Y;
  m.scale.copy(SKULL_SCALE);
  m.castShadow = true;
  return m;
}

function hairCap(radius: number, mat: THREE.Material, coverage: number, tilt: number) {
  const cap = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16, 0, Math.PI * 2, 0, Math.PI * coverage), mat);
  cap.position.set(0, 0.135, -0.012);
  cap.scale.set(0.97, 1.1, 1.02);
  cap.rotation.x = tilt;
  cap.castShadow = true;
  return cap;
}

function buildHair(head: THREE.Group, look: AvatarLook, hair: THREE.Material, stubble: THREE.Material) {
  const style = look.hairStyle;
  if (style === 'glatze') return;
  if (style === 'buzz' || style === 'undercut') head.add(hairCap(0.1625, stubble, 0.47, -0.3));
  if (style === 'buzz') return;
  if (style === 'undercut') {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 14), hair), 0, 0.245, 0.015).scale.set(1, 0.5, 1.15);
    return;
  }
  if (style === 'locken') {
    head.add(hairCap(0.168, hair, 0.45, -0.2));
    // Locken: kleine Kugeln auf der oberen Kopfhälfte (vorne über der Stirn höher)
    const curl = new THREE.SphereGeometry(0.042, 12, 10);
    for (let ring = 0; ring < 3; ring++) {
      const theta = 0.12 * Math.PI + ring * 0.13 * Math.PI;
      const n = 6 + ring * 4;
      for (let i = 0; i < n; i++) {
        const phi = (i / n) * Math.PI * 2 + ring * 0.4;
        const front = Math.sin(phi) > 0.55 && ring === 2; // Gesicht freilassen
        if (front) continue;
        const r = 0.172;
        const c = new THREE.Mesh(curl, hair);
        c.position.set(-r * Math.cos(phi) * Math.sin(theta) * SKULL_SCALE.x, SKULL_Y + r * Math.cos(theta) * SKULL_SCALE.y, r * Math.sin(phi) * Math.sin(theta));
        c.castShadow = true;
        head.add(c);
      }
    }
    return;
  }
  // Basis für alle übrigen Frisuren
  const longish = style === 'mittel' || style === 'lang';
  head.add(hairCap(longish ? 0.172 : 0.166, hair, longish ? 0.5 : 0.43, longish ? -0.18 : -0.25));
  if (style === 'scheitel') {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.11, 22, 14), hair), 0.035, 0.262, 0.03).scale.set(1.25, 0.48, 1.2);
  }
  if (longish) {
    // Hinterkopf & Seiten
    add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.06, 6, 16), hair), 0, 0.07, -0.065).scale.set(1.12, 1, 0.75);
    for (const x of [-1, 1]) add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.07, 6, 10), hair), x * 0.145, 0.075, 0.01);
  }
  if (style === 'lang') {
    const back = add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 6, 16), hair), 0, -0.1, -0.085);
    back.scale.set(1.05, 1, 0.5);
    back.castShadow = true;
    for (const x of [-1, 1]) {
      const strand = add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 6, 10), hair), x * 0.14, -0.04, 0.0);
      strand.rotation.z = x * -0.08;
    }
  }
  if (style === 'zopf') {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), hair), 0, 0.16, -0.175);
    const tail = add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.2, 6, 10), hair), 0, 0.02, -0.2);
    tail.rotation.x = 0.18;
    tail.castShadow = true;
  }
  if (style === 'dutt') {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), hair), 0, 0.275, -0.085).castShadow = true;
  }
}

function buildBeard(head: THREE.Group, look: AvatarLook, hair: THREE.Material, stubble: THREE.Material) {
  const b = look.beard;
  if (b === 'keiner') return;
  if (b === 'stoppeln') head.add(shell(0.1615, stubble, Math.PI * 0.56, Math.PI * 0.38, 0, Math.PI));
  if (b === 'kurz') head.add(shell(0.167, hair, Math.PI * 0.56, Math.PI * 0.4, 0, Math.PI));
  if (b === 'voll') {
    head.add(shell(0.176, hair, Math.PI * 0.52, Math.PI * 0.46, 0, Math.PI));
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), hair), 0, -0.02, 0.085).scale.set(1.15, 0.95, 0.85);
  }
  if (b === 'schnurrbart' || b === 'kinnbart' || b === 'kurz' || b === 'voll') {
    const z = b === 'voll' ? 0.18 : b === 'kurz' ? 0.17 : 0.158;
    for (const x of [-1, 1]) {
      const half = add(head, new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 4, 8), hair), x * 0.019, 0.083, z);
      half.rotation.z = Math.PI / 2 + x * 0.3;
    }
  }
  if (b === 'kinnbart') {
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), hair), 0, 0.012, 0.132).scale.set(1, 1.35, 0.7);
  }
}

function buildGlasses(head: THREE.Group, look: AvatarLook) {
  if (look.glasses === 'keine') return;
  const frame = std('#16181d', { roughness: 0.35, metalness: 0.6 });
  const lens = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1 });
  const round = look.glasses === 'rund';
  for (const x of [-0.056, 0.056]) {
    const rim = round ? new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 8, 28), frame) : new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 4), frame);
    if (!round) {
      rim.rotation.z = Math.PI / 4;
      rim.scale.set(1.08, 0.78, 1);
    }
    add(head, rim, x, 0.13, 0.166);
    const glass = add(head, new THREE.Mesh(new THREE.CircleGeometry(round ? 0.029 : 0.033, 20), lens), x, 0.13, 0.165);
    if (!round) glass.scale.set(1.05, 0.75, 1);
  }
  const bridge = add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6), frame), 0, 0.135, 0.168);
  bridge.rotation.z = Math.PI / 2;
  for (const x of [-1, 1]) add(head, new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.16), frame), x * 0.149, 0.135, 0.08);
}

/** Baut einen stilisierten Avatar aus Primitiven. Proportionen & Ausrüstung hängen von den Fortschritts-Parametern ab. */
function buildAvatar(p: AvatarParams, look: AvatarLook, hideGear = false): Rig {
  const has = (id: string) => !hideGear && p.unlocks.includes(id);
  const m = p.muscle;
  const lean = p.leanness;
  const posture = p.posture;
  const gold = has('gold');

  const skin = std(look.skin, { roughness: 0.65 });
  const shirt = std(look.shirtColor, { roughness: 0.8 });
  const trim = std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.35, roughness: 0.4 });
  const shorts = std('#111827', { roughness: 0.85 });
  const shoe = std('#e5e7eb', { roughness: 0.5 });
  const sole = has('shoes') ? std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.9 }) : std('#374151');
  const hair = std(look.hairColor, { roughness: 0.9 });
  // kurz rasiert: Haarfarbe mit Hautton gemischt
  const stubble = std(new THREE.Color(look.hairColor).lerp(new THREE.Color(look.skin), 0.5), { roughness: 0.95 });
  // Bartstoppeln noch heller, damit sie sich klar vom kurzen Bart unterscheiden
  const beardStubble = std(new THREE.Color(look.hairColor).lerp(new THREE.Color(look.skin), 0.72), { roughness: 1 });
  const armor = gold
    ? std(GOLD, { metalness: 0.9, roughness: 0.25, emissive: GOLD, emissiveIntensity: 0.15 })
    : std('#8a94a6', { metalness: 0.85, roughness: 0.3 });

  const bf = look.build === 'schmal' ? 0.91 : look.build === 'breit' ? 1.09 : 1;
  const curvy = look.figure === 'kurvig';
  const shoulderW = (1 + 0.3 * m) * bf * (curvy ? 0.95 : 1);
  const armS = (1 + 0.45 * m) * bf;
  const chestD = (1 + 0.25 * m) * bf;
  const legS = (1 + 0.25 * m) * bf * (curvy ? 1.08 : 1);
  const waist = (1.14 - 0.2 * lean - 0.04 * m) * (look.build === 'breit' ? 1.1 : look.build === 'schmal' ? 0.92 : 1);
  const hipW = waist * (curvy ? 1.2 : 1);

  const root = new THREE.Group();

  // Hüfte
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  root.add(hips);
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), shorts);
  pelvis.scale.set(0.2 * hipW, 0.13, 0.15 * hipW);
  hips.add(pelvis);

  // Wirbelsäule (Haltung = Vorneigung)
  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * shoulderW * 0.92 * (curvy ? 0.94 : 1), 0.22 * hipW * (curvy ? 0.92 : 1), 0.34, 24), shirt);
  abdomen.position.y = 0.15;
  abdomen.scale.z = 0.78 * (1 + 0.15 * (1 - lean));
  spine.add(abdomen);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), shirt);
  belly.position.set(0, 0.09, 0.03 + 0.03 * (1 - lean));
  belly.scale.set(0.95 * waist, 0.85, 0.45 + 0.3 * (1 - lean));
  spine.add(belly);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), shirt);
  chest.position.y = 0.38;
  chest.scale.set(0.27 * shoulderW, 0.2, 0.16 * chestD);
  chest.castShadow = true;
  spine.add(chest);
  if (curvy) {
    for (const x of [-0.075, 0.075]) {
      const bust = new THREE.Mesh(new THREE.SphereGeometry(0.072 * bf, 18, 14), shirt);
      bust.position.set(x * shoulderW, 0.35, 0.1 * chestD);
      bust.scale.set(1, 0.9, 0.85);
      spine.add(bust);
    }
  }
  if (has('shirt')) {
    // Performance-Shirt: Neon-Seitenstreifen
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.05), trim);
      stripe.position.set(side * 0.2 * shoulderW * 0.97, 0.28, 0);
      stripe.rotation.z = side * 0.12;
      spine.add(stripe);
    }
  }
  // Trim-Linie am Shirt
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), trim);
  collar.position.set(0, 0.555, 0.0);
  collar.rotation.x = Math.PI / 2;
  spine.add(collar);

  if (has('chest')) {
    const plate = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), armor);
    plate.position.set(0, 0.33, 0.015);
    plate.scale.set(0.29 * shoulderW, 0.26, (curvy ? 0.2 : 0.18) * chestD);
    plate.rotation.x = -Math.PI * 0.08;
    spine.add(plate);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), std(gold ? CYAN : ACCENT, { emissive: gold ? CYAN : ACCENT, emissiveIntensity: 1 }));
    gem.position.set(0, 0.42, 0.18 * chestD);
    spine.add(gem);
  }

  // Nacken & Kopf
  const neck = capsule(0.055 * (1 + 0.3 * m), 0.06, skin);
  neck.position.y = 0.6;
  spine.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.66;
  spine.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 24), skin);
  skull.scale.set(0.95, 1.08, 1);
  skull.position.y = 0.12;
  skull.castShadow = true;
  head.add(skull);
  buildFace(head, look, skin);
  buildHair(head, look, hair, stubble);
  buildBeard(head, look, hair, beardStubble);
  buildGlasses(head, look);
  if (has('headband')) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.018, 8, 32), trim);
    band.position.y = 0.19;
    band.rotation.x = Math.PI / 2 - 0.12;
    head.add(band);
  }
  let halo: THREE.Mesh | undefined;
  if (has('halo')) {
    halo = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 48), new THREE.MeshBasicMaterial({ color: GOLD }));
    halo.position.y = 0.42;
    halo.rotation.x = Math.PI / 2;
    head.add(halo);
  }

  // Arme
  const makeArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27 * shoulderW, 0.47, 0);
    spine.add(shoulder);
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.075 * armS, 18, 14), has('tank') ? skin : shirt);
    delt.castShadow = true;
    shoulder.add(delt);
    if (has('shoulders')) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.1 * armS, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), armor);
      pad.position.y = 0.025;
      pad.rotation.z = side * -0.35;
      shoulder.add(pad);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 10), gold ? armor : trim);
      spike.position.set(side * 0.03, 0.11, 0);
      spike.rotation.z = side * -0.5;
      shoulder.add(spike);
    }
    const upper = capsule(0.052 * armS, 0.22, skin);
    upper.position.y = -0.16;
    shoulder.add(upper);
    if (!has('tank')) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * armS, 0.06 * armS, 0.12, 16), shirt);
      sleeve.position.y = -0.05;
      shoulder.add(sleeve);
      if (has('shirt')) {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0615 * armS, 0.0615 * armS, 0.015, 16), trim);
        cuff.position.y = -0.105;
        shoulder.add(cuff);
      }
    }
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    shoulder.add(elbow);
    const fore = capsule(0.045 * (1 + 0.3 * m), 0.2, skin);
    fore.position.y = -0.14;
    elbow.add(fore);
    if (has('wristbands')) {
      const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * (1 + 0.3 * m), 0.05 * (1 + 0.3 * m), 0.05, 16), trim);
      wb.position.y = -0.25;
      elbow.add(wb);
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), skin);
    hand.position.y = -0.31;
    hand.scale.set(0.9, 1.1, 0.8);
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const L = makeArm(1);
  const R = makeArm(-1);

  // Beine
  for (const side of [1, -1] as const) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11 * hipW, -0.04, 0);
    hips.add(hip);
    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * legS, 0.085 * legS, 0.2, 16), shorts);
    shortLeg.position.y = -0.08;
    hip.add(shortLeg);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.087 * legS, 0.087 * legS, 0.018, 16), trim);
    stripe.position.y = -0.175;
    hip.add(stripe);
    const thigh = capsule(0.072 * legS, 0.26, skin);
    thigh.position.y = -0.25;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);
    const shin = capsule(0.056 * (1 + 0.2 * m), 0.3, skin);
    shin.position.y = -0.19;
    knee.add(shin);
    const shoeM = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.22, 2, 2, 2), shoe);
    shoeM.position.set(0, -0.44, 0.04);
    shoeM.castShadow = true;
    knee.add(shoeM);
    const soleM = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.225), sole);
    soleM.position.set(0, -0.48, 0.04);
    knee.add(soleM);
  }

  // Cape
  let cape: THREE.Mesh | undefined;
  if (has('cape')) {
    const geo = new THREE.PlaneGeometry(0.62 * shoulderW, 0.95, 8, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, -Math.pow(x / (0.31 * shoulderW), 2) * 0.06);
    }
    geo.computeVertexNormals();
    cape = new THREE.Mesh(geo, std(gold ? '#7a1020' : '#0f3b3a', { side: THREE.DoubleSide, roughness: 0.7, emissive: gold ? '#3a0610' : '#06302e', emissiveIntensity: 0.4 }));
    cape.position.set(0, 0.03, -0.17 * chestD);
    cape.geometry.translate(0, -0.475, 0);
    cape.position.y = 0.5;
    cape.rotation.x = 0.12;
    spine.add(cape);
  }

  // Aura
  const auraRings: THREE.Mesh[] = [];
  let particles: THREE.Points | undefined;
  let pillar: THREE.Mesh | undefined;
  if (p.aura > 0) {
    const auraColor = p.aura >= 3 ? GOLD : p.aura === 2 ? CYAN : ACCENT;
    const ringCount = p.aura >= 4 ? 2 : 1;
    for (let i = 0; i < ringCount; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 + i * 0.13, 0.01 + 0.004 * p.aura, 8, 72),
        new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08 + i * 0.05;
      root.add(ring);
      auraRings.push(ring);
    }
    pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.58, 2.1, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: auraColor, alphaMap: gradientTexture(), transparent: true, opacity: 0.1 + 0.04 * p.aura, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    pillar.position.y = 1.05;
    pillar.userData.baseOpacity = 0.1 + 0.04 * p.aura;
    root.add(pillar);
    if (p.aura >= 2) {
      const count = 60 + p.aura * 40;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.35 + Math.random() * 0.3;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = Math.random() * 2;
        positions[i * 3 + 2] = Math.sin(a) * r;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      particles = new THREE.Points(g, new THREE.PointsMaterial({ color: auraColor, size: 0.03, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      root.add(particles);
    }
  }

  const base = { spineLean: 0.24 * (1 - posture), headLean: 0.18 * (1 - posture), armOut: 0.1 + 0.12 * m };
  spine.rotation.x = base.spineLean;
  head.rotation.x = base.headLean * 0.6;
  L.shoulder.rotation.z = base.armOut;
  R.shoulder.rotation.z = -base.armOut;
  // Schultern bei schlechter Haltung nach vorn gerollt
  L.shoulder.position.z = R.shoulder.position.z = 0.04 * (1 - posture);

  return { root, spine, chest, head, armL: L.shoulder, armR: R.shoulder, elbowL: L.elbow, elbowR: R.elbow, cape, halo, auraRings, particles, pillar, base };
}

function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose?.();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const mm of mats) {
      for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
      mm.dispose();
    }
  });
}

export type AvatarFraming = 'body' | 'face';

const FRAMING: Record<AvatarFraming, { cam: [number, number, number]; target: [number, number, number] }> = {
  body: { cam: [0, 1.15, 4.7], target: [0, 0.92, 0] },
  face: { cam: [0, 1.8, 1.9], target: [0, 1.74, 0] },
};

export default function Avatar3D({
  params,
  look,
  hideGear = false,
  framing = 'body',
  flexSignal = 0,
  className,
}: {
  params: AvatarParams;
  look: AvatarLook;
  hideGear?: boolean;
  framing?: AvatarFraming;
  flexSignal?: number;
  className?: string;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{ scene: THREE.Scene; rig: Rig | null; flexUntil: number; camera: THREE.PerspectiveCamera; controls: OrbitControls } | null>(null);
  const [failed, setFailed] = useState(false);

  // Einmalig: Renderer, Szene, Kamera, Steuerung
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(0, 1.15, 4.7);

    scene.add(new THREE.HemisphereLight('#c9d6ff', '#1a1d24', 1.1));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(2.5, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    scene.add(key);
    const rim = new THREE.DirectionalLight(ACCENT, 1.6);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(CYAN, 0.9);
    rim2.position.set(3, 1.5, -2.5);
    scene.add(rim2);

    // Plattform
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.07, 64), std('#16181d', { roughness: 0.4, metalness: 0.4 }));
    platform.position.y = -0.035;
    platform.receiveShadow = true;
    scene.add(platform);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: ACCENT }));
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.002;
    scene.add(glowRing);
    const shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(0.84, 48), new THREE.ShadowMaterial({ opacity: 0.45 }));
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.001;
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = Math.PI / 2 - 0.35;
    controls.maxPolarAngle = Math.PI / 2 + 0.05;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    controls.update();
    // OrbitControls setzt touch-action:none – wir erlauben vertikales Scrollen der Seite, horizontal dreht den Avatar.
    renderer.domElement.style.touchAction = 'pan-y';
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    controls.addEventListener('start', () => {
      controls.autoRotate = false;
      clearTimeout(idleTimer);
    });
    controls.addEventListener('end', () => {
      idleTimer = setTimeout(() => (controls.autoRotate = true), 4000);
    });

    const state = { scene, rig: null as Rig | null, flexUntil: 0, camera, controls };
    sceneRef.current = state;

    // Tippen = Flex-Pose
    let downAt = 0;
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downAt = performance.now();
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (performance.now() - downAt < 250 && Math.hypot(e.clientX - downX, e.clientY - downY) < 8) state.flexUntil = performance.now() + 1800;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(mount);

    const timer = new THREE.Timer();
    timer.connect(document);
    let flexAmt = 0;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      timer.update();
      if (!visible || document.hidden) return;
      const dt = Math.min(timer.getDelta(), 0.05);
      const t = timer.getElapsed();
      const rig = state.rig;
      if (rig) {
        const target = performance.now() < state.flexUntil ? 1 : 0;
        flexAmt += (target - flexAmt) * Math.min(1, dt * 7);
        const breathe = Math.sin(t * 2.1);
        rig.chest.scale.y = 0.2 * (1 + 0.025 * breathe);
        rig.root.position.y = 0.005 * Math.sin(t * 2.1);
        rig.spine.rotation.x = rig.base.spineLean * (1 - flexAmt * 0.8) + 0.01 * breathe;
        rig.head.rotation.x = rig.base.headLean * 0.6 * (1 - flexAmt) - flexAmt * 0.08;
        const sway = 0.04 * Math.sin(t * 1.3);
        rig.armL.rotation.z = THREE.MathUtils.lerp(rig.base.armOut + sway, 1.55, flexAmt);
        rig.armR.rotation.z = THREE.MathUtils.lerp(-rig.base.armOut - sway, -1.55, flexAmt);
        rig.elbowL.rotation.z = THREE.MathUtils.lerp(0.08, 1.75, flexAmt);
        rig.elbowR.rotation.z = THREE.MathUtils.lerp(-0.08, -1.75, flexAmt);
        rig.armL.rotation.x = rig.armR.rotation.x = 0.04 * Math.sin(t * 1.3 + 1);
        if (rig.cape) rig.cape.rotation.x = 0.14 + 0.05 * Math.sin(t * 1.7);
        if (rig.halo) {
          rig.halo.position.y = 0.42 + 0.02 * Math.sin(t * 2);
          rig.halo.rotation.z = t * 0.6;
        }
        rig.auraRings.forEach((r, i) => {
          r.rotation.z = t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1);
          const s = 1 + 0.04 * Math.sin(t * 2 + i);
          r.scale.set(s, s, s);
        });
        if (rig.particles) {
          const pos = rig.particles.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i++) {
            let y = pos.getY(i) + dt * (0.25 + (i % 7) * 0.04);
            if (y > 2.1) y = 0;
            pos.setY(i, y);
          }
          pos.needsUpdate = true;
        }
        if (rig.pillar) (rig.pillar.material as THREE.MeshBasicMaterial).opacity = rig.pillar.userData.baseOpacity * (0.8 + 0.2 * Math.sin(t * 1.6));
      }
      glowRing.material.color.copy(ACCENT).multiplyScalar(0.75 + 0.25 * Math.sin(t * 2));
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      timer.dispose();
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      disposeObject(scene);
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, []);

  // Avatar neu aufbauen, wenn sich Fortschritt/Unlocks ändern
  const key = JSON.stringify({ ...params, muscle: params.muscle.toFixed(2), leanness: params.leanness.toFixed(2), posture: params.posture.toFixed(2), look, hideGear });
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    if (s.rig) {
      s.scene.remove(s.rig.root);
      disposeObject(s.rig.root);
    }
    const rig = buildAvatar(params, look, hideGear);
    s.scene.add(rig.root);
    s.rig = rig;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Kamera: Ganzkörper oder Gesicht
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    const f = FRAMING[framing];
    s.camera.position.set(...f.cam);
    s.controls.target.set(...f.target);
    s.controls.update();
  }, [framing]);

  // Externes Signal (z. B. Level-Up) → Flex
  useEffect(() => {
    if (flexSignal && sceneRef.current) sceneRef.current.flexUntil = performance.now() + 2200;
  }, [flexSignal]);

  if (failed) {
    return (
      <div className={className}>
        <div className="flex h-full items-center justify-center text-6xl" aria-label="Avatar">
          🏋️
        </div>
      </div>
    );
  }
  return <div ref={mountRef} className={className} aria-label="3D-Avatar – zum Drehen wischen, zum Flexen tippen" role="img" />;
}
