import * as THREE from 'three';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import { computeGrade } from './scav.ts';
import { createGlobeTextures, latLngToVector3 } from './globeTextures.ts';
import { INTELLIGENCE_SERVICES, type IntelligenceServiceId } from './cognitiveArchitecture.ts';

export type Mode3D = 'network' | 'globe' | 'chronology' | 'corpus' | 'architecture';

export interface SceneItemRecord {
  title: string;
  type: string;
  details: string;
  evidenceStatus?: 'supported' | 'proposed' | 'contested' | 'missing' | 'illustrative';
  sourcesCount?: number;
  destinationTab?: TabKey;
}

export interface AnimatedPulse {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  t: number;
  speed: number;
}

export interface SceneLabelEntry {
  sprite: THREE.Sprite;
  anchorPos: THREE.Vector3;
  baseLift: number;
}

export interface BuiltSceneContext {
  interactiveObjects: THREE.Object3D[];
  itemDataMap: Map<THREE.Object3D, SceneItemRecord>;
  pulses: AnimatedPulse[];
  labels: SceneLabelEntry[];
  disposables: Array<{ dispose: () => void }>;
  cameraPreset: { pos: [number, number, number]; target: [number, number, number] };
  isIllustrative: boolean;
  legend: Array<{ color: string; label: string; style?: 'solid' | 'dashed' }>;
}

// Reusable scratch math objects (zero GC in render loops)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function track<T extends { dispose: () => void }>(
  disposables: Array<{ dispose: () => void }>,
  obj: T
): T {
  disposables.push(obj);
  return obj;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function createTextSprite(
  title: string,
  subtext: string | undefined,
  accentHex: string,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 136;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark crisp rounded card (no blur needed over WebGL)
  const x = 10;
  const y = 10;
  const w = 492;
  const h = 116;
  const r = 20;
  ctx.fillStyle = 'rgba(11, 16, 27, 0.92)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left accent bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(x + 16, y + 24, 6, h - 48);

  const label = title.length > 26 ? `${title.slice(0, 24)}…` : title;
  ctx.font = '700 30px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 36, subtext ? y + 42 : y + h / 2);

  if (subtext) {
    const sub = subtext.length > 34 ? `${subtext.slice(0, 32)}…` : subtext;
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(sub, x + 36, y + 80);
  }

  const texture = track(disposables, new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);

  const mat = track(
    disposables,
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: 0.95,
    })
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.62, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function createCircuitGridTexture(
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d121d';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Secondary micro-ticks at intersections
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  for (let x = 0; x <= size; x += step * 2) {
    for (let y = 0; y <= size; y += step * 2) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  const tex = track(disposables, new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createGlassMat(
  tint: number,
  reduced: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.MeshPhysicalMaterial {
  return track(
    disposables,
    new THREE.MeshPhysicalMaterial({
      color: tint,
      metalness: 0.05,
      roughness: 0.08,
      ior: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transmission: reduced ? 0 : 0.72,
      thickness: 0.6,
      transparent: true,
      opacity: reduced ? 0.42 : 0.85,
      depthWrite: false,
    })
  );
}

function addPipeBetween(
  scene: THREE.Scene,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  color: number,
  radius: number,
  disposables: Array<{ dispose: () => void }>,
  options?: { dashed?: boolean; emissiveIntensity?: number; addPulse?: AnimatedPulse[]; speed?: number }
) {
  _vA.subVectors(p2, p1);
  const len = _vA.length();
  if (len < 0.002) return;

  if (options?.dashed) {
    const segCount = Math.max(4, Math.min(18, Math.floor(len / 0.38)));
    const mat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: options.emissiveIntensity ?? 0.35,
        roughness: 0.4,
        metalness: 0.4,
      })
    );
    const geom = track(disposables, new THREE.CylinderGeometry(radius, radius, len / (segCount * 1.8), 6));
    const q = new THREE.Quaternion().setFromUnitVectors(_up, _vA.clone().normalize());
    for (let i = 0; i < segCount; i++) {
      const f = (i + 0.5) / segCount;
      const m = new THREE.Mesh(geom, mat);
      m.position.lerpVectors(p1, p2, f);
      m.quaternion.copy(q);
      scene.add(m);
    }
    return;
  }

  const geom = track(disposables, new THREE.CylinderGeometry(radius, radius, len, 10));
  const mat = track(
    disposables,
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: options?.emissiveIntensity ?? 0.25,
      roughness: 0.28,
      metalness: 0.72,
    })
  );
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_up, _vA.clone().normalize());
  scene.add(mesh);

  if (options?.addPulse) {
    const curve = new THREE.LineCurve3(p1.clone(), p2.clone());
    const pGeom = track(disposables, new THREE.SphereGeometry(radius * 2.2, 10, 10));
    const pMat = track(
      disposables,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const pMesh = new THREE.Mesh(pGeom, pMat);
    pMesh.position.copy(p1);
    scene.add(pMesh);
    options.addPulse.push({
      mesh: pMesh,
      curve,
      t: Math.random(),
      speed: options.speed ?? 0.28,
    });
  }
}

function addLabel(
  scene: THREE.Scene,
  labels: SceneLabelEntry[],
  showLabels: boolean,
  anchorPos: THREE.Vector3,
  baseLift: number,
  title: string,
  subtitle: string | undefined,
  accentHex: string,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>
) {
  if (!showLabels) return;
  const sprite = createTextSprite(title, subtitle, accentHex, maxAnisotropy, disposables);
  sprite.position.set(anchorPos.x, anchorPos.y + baseLift, anchorPos.z);
  scene.add(sprite);
  labels.push({ sprite, anchorPos: anchorPos.clone(), baseLift });
}

function createStudioFloor(
  scene: THREE.Scene,
  radius: number,
  y: number,
  reduced: boolean,
  maxAnisotropy: number,
  disposables: Array<{ dispose: () => void }>
) {
  const tex = createCircuitGridTexture(maxAnisotropy, disposables);
  const geom = track(disposables, new THREE.CylinderGeometry(radius, radius * 1.04, 0.25, reduced ? 24 : 64));
  const mat = track(
    disposables,
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.78,
      metalness: 0.28,
    })
  );
  const base = new THREE.Mesh(geom, mat);
  base.position.y = y - 0.125;
  base.receiveShadow = !reduced;
  scene.add(base);

  const rimGeom = track(disposables, new THREE.TorusGeometry(radius, 0.04, 8, reduced ? 24 : 64));
  const rimMat = track(
    disposables,
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
  );
  const rim = new THREE.Mesh(rimGeom, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = y + 0.01;
  scene.add(rim);
}

function registerInteractive(
  hitObj: THREE.Object3D,
  record: SceneItemRecord,
  interactiveObjects: THREE.Object3D[],
  itemDataMap: Map<THREE.Object3D, SceneItemRecord>
) {
  interactiveObjects.push(hitObj);
  itemDataMap.set(hitObj, record);
}

// ============================================================================
// 1. Evidence & Relationship Network (Composite Nodes + Strict Evidence Links)
// ============================================================================
export function buildRelationshipNetwork(
  scene: THREE.Scene,
  activeCase: InvestigationCase | null,
  opts: { spread: number; showLabels: boolean; reduced: boolean; maxAnisotropy: number }
): BuiltSceneContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveObjects: THREE.Object3D[] = [];
  const itemDataMap = new Map<THREE.Object3D, SceneItemRecord>();
  const pulses: AnimatedPulse[] = [];
  const labels: SceneLabelEntry[] = [];
  const segs = opts.reduced ? 14 : 28;

  createStudioFloor(scene, 7.5 * opts.spread, -3.1, opts.reduced, opts.maxAnisotropy, disposables);

  const rawEntities = activeCase?.entities || [];
  const rawEdges = activeCase?.edges || [];
  const isIllustrative = rawEntities.length === 0;

  const entities = isIllustrative
    ? [
        { id: 'demo_org', name: 'Sample Energy Corp', type: 'company' as const, aliases: [], docs: [] },
        { id: 'demo_person', name: 'Sample Official', type: 'person' as const, aliases: [], docs: [] },
        { id: 'demo_gov', name: 'Policy Committee', type: 'government' as const, aliases: [], docs: [] },
        { id: 'demo_firm', name: 'Advisory Partners', type: 'organisation' as const, aliases: [], docs: [] },
      ]
    : rawEntities;

  const entityPos = new Map<string, THREE.Vector3>();
  const total = entities.length;

  entities.forEach((ent, idx) => {
    const phi = Math.acos(-1 + (2 * idx + 1) / Math.max(1, total));
    const theta = Math.sqrt(total * Math.PI) * phi;
    const rad = (isIllustrative ? 3.2 : Math.min(5.2, 2.8 + total * 0.14)) * opts.spread;

    const x = rad * Math.cos(theta) * Math.sin(phi);
    const y = Math.max(-1.6, Math.min(2.6, rad * Math.cos(phi) * 0.62 + 0.35));
    const z = rad * Math.sin(theta) * Math.sin(phi);
    const pos = new THREE.Vector3(x, y, z);
    entityPos.set(ent.id, pos);

    const col =
      ent.type === 'person'
        ? 0x3b82f6
        : ent.type === 'company' || ent.type === 'organisation'
        ? 0x10b981
        : ent.type === 'government'
        ? 0x8b5cf6
        : 0xf59e0b;
    const hexStr = '#' + col.toString(16).padStart(6, '0');

    // Composite 4-part entity pod (pedestal + core + metallic collar + crown cap)
    const grp = new THREE.Group();
    grp.position.copy(pos);

    const coreGeom =
      ent.type === 'company' || ent.type === 'organisation'
        ? track(disposables, new THREE.ExtrudeGeometry(createRoundedRectShape(0.76, 0.76, 0.14), { depth: 0.54, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 }))
        : ent.type === 'government'
        ? track(disposables, new THREE.CylinderGeometry(0.42, 0.48, 0.72, segs))
        : ent.type === 'person'
        ? track(disposables, new THREE.SphereGeometry(0.42, segs, segs))
        : track(disposables, new THREE.OctahedronGeometry(0.46, 0));

    if (ent.type === 'company' || ent.type === 'organisation') {
      coreGeom.center();
    }

    const coreMat = track(
      disposables,
      new THREE.MeshPhysicalMaterial({
        color: col,
        metalness: 0.25,
        roughness: 0.22,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      })
    );
    const core = new THREE.Mesh(coreGeom, coreMat);
    core.castShadow = !opts.reduced;
    core.receiveShadow = !opts.reduced;
    grp.add(core);

    const collarGeom = track(disposables, new THREE.TorusGeometry(0.62, 0.032, 8, segs));
    const collarMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 })
    );
    const collar = new THREE.Mesh(collarGeom, collarMat);
    collar.rotation.x = Math.PI / 2.2;
    grp.add(collar);

    const baseGeom = track(disposables, new THREE.CylinderGeometry(0.24, 0.34, 0.14, 16));
    const baseMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.55 })
    );
    const base = new THREE.Mesh(baseGeom, baseMat);
    base.position.y = -0.52;
    grp.add(base);

    const dotGeom = track(disposables, new THREE.SphereGeometry(0.11, 10, 10));
    const dotMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.15 })
    );
    const dot = new THREE.Mesh(dotGeom, dotMat);
    dot.position.y = 0.56;
    grp.add(dot);

    scene.add(grp);

    // Subtle vertical tether to studio deck so spatial depth reads clearly
    addPipeBetween(
      scene,
      new THREE.Vector3(x, y - 0.56, z),
      new THREE.Vector3(x, -3.08, z),
      0x334155,
      0.012,
      disposables,
      { emissiveIntensity: 0.05 }
    );

    const linkedEdges = rawEdges.filter((e) => e.from === ent.id || e.to === ent.id).length;
    registerInteractive(
      core,
      {
        title: ent.name,
        type: `Entity · ${ent.type}`,
        details: isIllustrative
          ? 'Illustrative placeholder node (your active case has no entities yet). Add entities or run extraction in Evidence to display real documented records.'
          : `Type: ${ent.type}\nAliases: ${ent.aliases?.join(', ') || 'None'}\nLinked Docs: ${ent.docs?.length || 0}\nDocumented Edges: ${linkedEdges}`,
        evidenceStatus: isIllustrative ? 'illustrative' : linkedEdges > 0 ? 'supported' : 'proposed',
        sourcesCount: ent.docs?.length || 0,
        destinationTab: 'evidence',
      },
      interactiveObjects,
      itemDataMap
    );

    addLabel(scene, labels, opts.showLabels, pos, 1.0, ent.name, ent.type, hexStr, opts.maxAnisotropy, disposables);
  });

  if (isIllustrative) {
    // Clearly marked illustrative links (dashed/proposed vs solid)
    addPipeBetween(scene, entityPos.get('demo_org')!, entityPos.get('demo_firm')!, 0x10b981, 0.045, disposables, { addPulse: pulses, speed: 0.25 });
    addPipeBetween(scene, entityPos.get('demo_firm')!, entityPos.get('demo_person')!, 0x3b82f6, 0.032, disposables, { dashed: true });
    addPipeBetween(scene, entityPos.get('demo_person')!, entityPos.get('demo_gov')!, 0xf59e0b, 0.032, disposables, { dashed: true });
  } else {
    // STRICT: Only render actual edges stored in activeCase.edges
    rawEdges.forEach((edge) => {
      const p1 = entityPos.get(edge.from);
      const p2 = entityPos.get(edge.to);
      if (!p1 || !p2) return;
      const g = computeGrade(edge);
      const isContested = edge.st === 'contested' || (edge.contra && edge.contra.length > 0);
      const isApproved = edge.st === 'approved' || g >= 5;
      const color = isContested ? 0xef4444 : isApproved ? 0x10b981 : g >= 3 ? 0x3b82f6 : 0xf59e0b;
      const isHypothesis = !isApproved;

      addPipeBetween(scene, p1, p2, color, 0.02 + (g / 7) * 0.032, disposables, {
        dashed: isHypothesis,
        emissiveIntensity: isContested ? 0.5 : 0.25,
        addPulse: isApproved && !opts.reduced ? pulses : undefined,
        speed: 0.22 + (g / 7) * 0.14,
      });

      // Midpoint diamond marker for contested links
      if (isContested) {
        _vMid.addVectors(p1, p2).multiplyScalar(0.5);
        const wGeom = track(disposables, new THREE.OctahedronGeometry(0.18, 0));
        const wMat = track(
          disposables,
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.6, roughness: 0.25 })
        );
        const wMesh = new THREE.Mesh(wGeom, wMat);
        wMesh.position.copy(_vMid);
        scene.add(wMesh);
        registerInteractive(
          wMesh,
          {
            title: `Contested: ${edge.rel.replace(/_/g, ' ')}`,
            type: `Relationship · Grade ${g}/7`,
            details: `Status: ${edge.st}\nSupporting Sources: ${edge.src.length}\nCounter-evidence items: ${edge.contra.length}\nPrimary Reviewed: ${edge.primaryReviewed ? 'Yes' : 'No'}`,
            evidenceStatus: 'contested',
            sourcesCount: edge.src.length,
            destinationTab: 'evidence',
          },
          interactiveObjects,
          itemDataMap
        );
      }
    });
  }

  return {
    interactiveObjects,
    itemDataMap,
    pulses,
    labels,
    disposables,
    cameraPreset: { pos: [0, 3.6, 10.5], target: [0, 0, 0] },
    isIllustrative,
    legend: [
      { color: '#10b981', label: 'Supported / Approved (solid + pulse)', style: 'solid' },
      { color: '#3b82f6', label: 'Proposed / Unproven (dashed)', style: 'dashed' },
      { color: '#ef4444', label: 'Contested / Counter-evidence', style: 'dashed' },
      { color: '#8b5cf6', label: 'Government · Amber: Other', style: 'solid' },
    ],
  };
}

// ============================================================================
// 2. Geographic Intelligence Globe (Curved Great-Circle Arcs + Pin Beacons)
// ============================================================================
export function buildGeographicGlobe(
  scene: THREE.Scene,
  activeCase: InvestigationCase | null,
  opts: { spread: number; showLabels: boolean; reduced: boolean; maxAnisotropy: number }
): BuiltSceneContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveObjects: THREE.Object3D[] = [];
  const itemDataMap = new Map<THREE.Object3D, SceneItemRecord>();
  const pulses: AnimatedPulse[] = [];
  const labels: SceneLabelEntry[] = [];

  const globeRadius = 2.65;
  const { map, roughnessMap, bumpMap } = createGlobeTextures(true, opts.reduced ? 1 : opts.maxAnisotropy);
  track(disposables, map);
  track(disposables, roughnessMap);
  track(disposables, bumpMap);

  const gGeom = track(disposables, new THREE.SphereGeometry(globeRadius, opts.reduced ? 32 : 64, opts.reduced ? 24 : 48));
  const gMat = track(
    disposables,
    new THREE.MeshPhysicalMaterial({
      map,
      roughnessMap,
      bumpMap,
      bumpScale: 0.045,
      roughness: 0.72,
      metalness: 0.12,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    })
  );
  const globe = new THREE.Mesh(gGeom, gMat);
  globe.receiveShadow = !opts.reduced;
  scene.add(globe);

  // Subtle orbital ring for high-precision geographic feel
  const orbitGeom = track(disposables, new THREE.TorusGeometry(globeRadius * 1.24, 0.012, 8, opts.reduced ? 36 : 96));
  const orbitMat = track(
    disposables,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 })
  );
  const orbitRing = new THREE.Mesh(orbitGeom, orbitMat);
  orbitRing.rotation.x = Math.PI / 2.4;
  scene.add(orbitRing);

  // Atmosphere halo shell (BackSide, depthWrite off)
  const atmoGeom = track(disposables, new THREE.SphereGeometry(globeRadius * 1.07, 32, 24));
  const atmoMat = track(
    disposables,
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  scene.add(new THREE.Mesh(atmoGeom, atmoMat));

  const realRegions = activeCase?.globalInterests?.regions || [];
  const isIllustrative = realRegions.length === 0;
  const points = isIllustrative
    ? [
        { id: 'uk', lat: 51.5074, lng: -0.1278, regionName: 'London', country: 'UK', actorName: 'Sample Ministry', interestTitle: 'Illustrative policy node', sector: 'policy', sourceIds: [] as string[] },
        { id: 'us', lat: 38.9072, lng: -77.0369, regionName: 'Washington DC', country: 'US', actorName: 'Sample Registry', interestTitle: 'Illustrative filing node', sector: 'political', sourceIds: [] as string[] },
        { id: 'za', lat: -25.7479, lng: 28.2293, regionName: 'Pretoria', country: 'South Africa', actorName: 'Sample Regulator', interestTitle: 'Illustrative oversight node', sector: 'policy', sourceIds: [] as string[] },
        { id: 'ch', lat: 46.2044, lng: 6.1432, regionName: 'Geneva', country: 'Switzerland', actorName: 'Sample Forum', interestTitle: 'Illustrative trade hub', sector: 'corporate', sourceIds: [] as string[] },
        { id: 'sg', lat: 1.3521, lng: 103.8198, regionName: 'Singapore', country: 'Singapore', actorName: 'Sample Clearing', interestTitle: 'Illustrative shipping hub', sector: 'corporate', sourceIds: [] as string[] },
      ]
    : realRegions;

  const pinVectors: THREE.Vector3[] = [];
  points.forEach((pt) => {
    const surface = latLngToVector3(pt.lat, pt.lng, globeRadius);
    const tip = latLngToVector3(pt.lat, pt.lng, globeRadius + 0.34);
    pinVectors.push(surface.clone());

    const normal = surface.clone().normalize();
    const isVerified = pt.sourceIds && pt.sourceIds.length >= 2;
    const pinColor = isIllustrative ? 0xf59e0b : isVerified ? 0x10b981 : 0x22d3ee;
    const hexStr = '#' + pinColor.toString(16).padStart(6, '0');

    // 3-part beacon pin seated flush on globe surface
    const baseGeom = track(disposables, new THREE.CylinderGeometry(0.11, 0.14, 0.04, 14));
    const baseMat = track(disposables, new THREE.MeshStandardMaterial({ color: pinColor, emissive: pinColor, emissiveIntensity: 0.45, roughness: 0.3 }));
    const base = new THREE.Mesh(baseGeom, baseMat);
    base.position.copy(surface);
    base.quaternion.setFromUnitVectors(_up, normal);
    scene.add(base);

    addPipeBetween(scene, surface, tip, 0xe2e8f0, 0.018, disposables, { emissiveIntensity: 0.15 });

    const headGeom = track(disposables, new THREE.OctahedronGeometry(0.12, 0));
    const headMat = track(
      disposables,
      new THREE.MeshPhysicalMaterial({ color: pinColor, emissive: pinColor, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.18, clearcoat: 1 })
    );
    const head = new THREE.Mesh(headGeom, headMat);
    head.position.copy(tip);
    scene.add(head);

    registerInteractive(
      head,
      {
        title: `${pt.regionName} (${pt.country})`,
        type: `Geographic Pin · ${pt.sector}`,
        details: `Actor: ${pt.actorName}\nInterest: ${pt.interestTitle}\nCoords: ${pt.lat.toFixed(2)}, ${pt.lng.toFixed(2)}\nLinked Sources: ${pt.sourceIds?.length || 0}`,
        evidenceStatus: isIllustrative ? 'illustrative' : isVerified ? 'supported' : 'proposed',
        sourcesCount: pt.sourceIds?.length || 0,
        destinationTab: 'globe',
      },
      interactiveObjects,
      itemDataMap
    );

    const labelPos = latLngToVector3(pt.lat, pt.lng, globeRadius + 0.56);
    addLabel(scene, labels, opts.showLabels, labelPos, 0.18, pt.regionName, pt.actorName, hexStr, opts.maxAnisotropy, disposables);
  });

  // Curved great-circle arcs linking nodes (strictly sequential / shared-actor pairs)
  const arcPairs: Array<[number, number, boolean]> = [];
  if (isIllustrative) {
    arcPairs.push([0, 1, false], [0, 2, true], [0, 3, false], [3, 4, true], [2, 4, true]);
  } else {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const sameActor =
          points[i].actorName.trim().toLowerCase() === points[j].actorName.trim().toLowerCase();
        const sharedSource =
          (points[i].sourceIds || []).some((sid) => (points[j].sourceIds || []).includes(sid));
        if (sameActor || sharedSource) {
          arcPairs.push([i, j, !sharedSource]);
        }
      }
    }
  }

  arcPairs.forEach(([i, j, unverified]) => {
    const start = pinVectors[i];
    const end = pinVectors[j];
    const dist = start.distanceTo(end);
    const midHeight = globeRadius + 0.45 + Math.min(1.65, dist * 0.28);
    _vMid.addVectors(start, end).normalize().multiplyScalar(midHeight);
    _vA.lerpVectors(start, _vMid, 0.55).normalize().multiplyScalar(globeRadius + (midHeight - globeRadius) * 0.85);
    _vB.lerpVectors(end, _vMid, 0.55).normalize().multiplyScalar(globeRadius + (midHeight - globeRadius) * 0.85);

    const curve = new THREE.CatmullRomCurve3([start.clone(), _vA.clone(), _vMid.clone(), _vB.clone(), end.clone()]);
    const arcColor = isIllustrative ? 0xf59e0b : unverified ? 0x22d3ee : 0x10b981;
    const tGeom = track(disposables, new THREE.TubeGeometry(curve, opts.reduced ? 20 : 40, unverified ? 0.015 : 0.024, 6, false));
    const tMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color: arcColor,
        emissive: arcColor,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        transparent: unverified,
        opacity: unverified ? 0.72 : 1,
      })
    );
    scene.add(new THREE.Mesh(tGeom, tMat));

    if (!opts.reduced) {
      const pGeom = track(disposables, new THREE.SphereGeometry(0.055, 8, 8));
      const pMat = track(disposables, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const pMesh = new THREE.Mesh(pGeom, pMat);
      scene.add(pMesh);
      pulses.push({ mesh: pMesh, curve, t: Math.random(), speed: 0.22 });
    }
  });

  return {
    interactiveObjects,
    itemDataMap,
    pulses,
    labels,
    disposables,
    cameraPreset: { pos: [0, 2.2, 8.6], target: [0, 0, 0] },
    isIllustrative,
    legend: [
      { color: '#10b981', label: 'Verified shared-source arc', style: 'solid' },
      { color: '#22d3ee', label: 'Same actor / unverified arc', style: 'dashed' },
      { color: '#f59e0b', label: 'Illustrative demo pin', style: 'solid' },
    ],
  };
}

// ============================================================================
// 3. Stepped Chronology & Squeeze Through Timeline (Missing-Link Markers)
// ============================================================================
export function buildSteppedChronology(
  scene: THREE.Scene,
  activeCase: InvestigationCase | null,
  opts: { spread: number; showLabels: boolean; reduced: boolean; maxAnisotropy: number }
): BuiltSceneContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveObjects: THREE.Object3D[] = [];
  const itemDataMap = new Map<THREE.Object3D, SceneItemRecord>();
  const pulses: AnimatedPulse[] = [];
  const labels: SceneLabelEntry[] = [];

  createStudioFloor(scene, 9.5 * opts.spread, -2.2, opts.reduced, opts.maxAnisotropy, disposables);

  const realEvents = [...(activeCase?.events || [])].sort((a, b) =>
    (a.date || '').localeCompare(b.date || '')
  );
  const squeezeTraces = activeCase?.squeeze || [];
  const isIllustrative = realEvents.length === 0 && squeezeTraces.length === 0;

  type StepNode = {
    title: string;
    date: string;
    actors: string;
    notes: string;
    hasGapAfter: boolean;
    gapReason?: string;
    status: 'supported' | 'proposed' | 'missing' | 'illustrative';
  };

  const steps: StepNode[] = isIllustrative
    ? [
        { title: 'Public Problem Stated', date: 'Stage 1', actors: 'Government Notice', notes: 'Initial public-interest rationale documented.', hasGapAfter: false, status: 'illustrative' },
        { title: 'Lobbying Contact', date: 'Stage 2', actors: 'Private Interest', notes: 'Recorded contact prior to policy draft.', hasGapAfter: true, gapReason: 'Missing direct link proving draft wording came from this contact.', status: 'missing' },
        { title: 'Rule Amendment', date: 'Stage 3', actors: 'Committee', notes: 'Draft text opens new eligibility criteria.', hasGapAfter: false, status: 'illustrative' },
        { title: 'Contract Awarded', date: 'Stage 4', actors: 'Beneficiary', notes: 'Award recorded; causal link still requires verification.', hasGapAfter: false, status: 'illustrative' },
      ]
    : [
        ...realEvents.map((ev, i) => ({
          title: ev.title,
          date: ev.date || 'Undated',
          actors: ev.actors || 'Unspecified actors',
          notes: ev.notes || 'Recorded chronological event.',
          hasGapAfter: !ev.source && i < realEvents.length - 1,
          gapReason: !ev.source ? 'No linked primary source recorded for this transition.' : undefined,
          status: (ev.source || ev.url ? 'supported' : 'proposed') as StepNode['status'],
        })),
        ...squeezeTraces.map((sq) => ({
          title: sq.bill || sq.actor,
          date: sq.entryDate || sq.lobbyDate || 'Squeeze Step',
          actors: sq.actor,
          notes: `Outcome: ${sq.outcome}\nBeneficiary: ${sq.beneficiary || 'Not documented'}\nCounter-evidence: ${sq.counter || 'None recorded'}`,
          hasGapAfter: !sq.linkEvidence,
          gapReason: !sq.linkEvidence ? 'Missing explicit evidence linking lobbying request to policy text.' : undefined,
          status: (sq.linkEvidence ? 'supported' : 'missing') as StepNode['status'],
        })),
      ].slice(0, 12);

  const count = steps.length;
  const xSpan = Math.max(4, (count - 1) * 2.1 * opts.spread);
  const stepPositions: THREE.Vector3[] = [];

  steps.forEach((step, idx) => {
    const t = count > 1 ? idx / (count - 1) : 0.5;
    const x = (t - 0.5) * xSpan;
    const z = (idx % 2 === 0 ? -0.55 : 0.55) * opts.spread;
    const plinthH = 0.7 + idx * 0.42;
    const baseY = -2.18;
    const topY = baseY + plinthH;
    const center = new THREE.Vector3(x, topY + 0.35, z);
    stepPositions.push(center);

    const accent =
      step.status === 'supported'
        ? 0x10b981
        : step.status === 'missing'
        ? 0xf59e0b
        : step.status === 'illustrative'
        ? 0x8b5cf6
        : 0x3b82f6;
    const hexStr = '#' + accent.toString(16).padStart(6, '0');

    // Architectural stepped plinth
    const pGeom = track(
      disposables,
      new THREE.ExtrudeGeometry(createRoundedRectShape(1.15, 0.9, 0.12), {
        depth: plinthH,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      })
    );
    pGeom.rotateX(-Math.PI / 2);
    const pMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.45 })
    );
    const plinth = new THREE.Mesh(pGeom, pMat);
    plinth.position.set(x, baseY, z);
    plinth.castShadow = !opts.reduced;
    plinth.receiveShadow = !opts.reduced;
    scene.add(plinth);

    // Glowing cap strip flush atop plinth
    const capGeom = track(disposables, new THREE.BoxGeometry(1.1, 0.08, 0.86));
    const capMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.5 })
    );
    const cap = new THREE.Mesh(capGeom, capMat);
    cap.position.set(x, topY + 0.04, z);
    scene.add(cap);

    // Glass milestone prism
    const prismGeom = track(disposables, new THREE.BoxGeometry(0.68, 0.56, 0.5));
    const prismMat = createGlassMat(accent, opts.reduced, disposables);
    const prism = new THREE.Mesh(prismGeom, prismMat);
    prism.position.copy(center);
    scene.add(prism);

    registerInteractive(
      plinth,
      {
        title: step.title,
        type: `Milestone · ${step.date}`,
        details: `Actors: ${step.actors}\n${step.notes}${step.gapReason ? `\n\n⚠ Gap: ${step.gapReason}` : ''}`,
        evidenceStatus: step.status,
        destinationTab: 'chronology',
      },
      interactiveObjects,
      itemDataMap
    );
    registerInteractive(
      prism,
      itemDataMap.get(plinth)!,
      interactiveObjects,
      itemDataMap
    );

    addLabel(scene, labels, opts.showLabels, center, 0.82, step.title, step.date, hexStr, opts.maxAnisotropy, disposables);

    if (idx > 0) {
      const prev = stepPositions[idx - 1];
      const prevStep = steps[idx - 1];
      if (prevStep.hasGapAfter) {
        addPipeBetween(scene, prev, center, 0xf59e0b, 0.032, disposables, { dashed: true, emissiveIntensity: 0.65 });
        _vMid.addVectors(prev, center).multiplyScalar(0.5);
        _vMid.y += 0.32;
        const gMarkerGeom = track(disposables, new THREE.OctahedronGeometry(0.22, 0));
        const gMarkerMat = track(
          disposables,
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.75, roughness: 0.2 })
        );
        const gMarker = new THREE.Mesh(gMarkerGeom, gMarkerMat);
        gMarker.position.copy(_vMid);
        scene.add(gMarker);
        registerInteractive(
          gMarker,
          {
            title: 'Missing Evidentiary Link',
            type: 'Squeeze Through Gap',
            details: prevStep.gapReason || 'No documented source bridges these two chronological steps. Do not presume causation.',
            evidenceStatus: 'missing',
            destinationTab: 'chronology',
          },
          interactiveObjects,
          itemDataMap
        );
      } else {
        addPipeBetween(scene, prev, center, 0x38bdf8, 0.032, disposables, {
          addPulse: !opts.reduced ? pulses : undefined,
          speed: 0.32,
        });
      }
    }
  });

  return {
    interactiveObjects,
    itemDataMap,
    pulses,
    labels,
    disposables,
    cameraPreset: { pos: [0, 4.4, 12.2], target: [0, 0.2, 0] },
    isIllustrative,
    legend: [
      { color: '#10b981', label: 'Documented step with source', style: 'solid' },
      { color: '#3b82f6', label: 'Recorded milestone (needs source check)', style: 'solid' },
      { color: '#f59e0b', label: 'Missing evidentiary link (dashed + beacon)', style: 'dashed' },
    ],
  };
}

// ============================================================================
// 4. Layered Cutaway Document & Corpus Structures
// ============================================================================
export function buildDocumentCorpus(
  scene: THREE.Scene,
  activeCase: InvestigationCase | null,
  opts: { spread: number; showLabels: boolean; reduced: boolean; maxAnisotropy: number }
): BuiltSceneContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveObjects: THREE.Object3D[] = [];
  const itemDataMap = new Map<THREE.Object3D, SceneItemRecord>();
  const pulses: AnimatedPulse[] = [];
  const labels: SceneLabelEntry[] = [];

  createStudioFloor(scene, 8.2 * opts.spread, -2.0, opts.reduced, opts.maxAnisotropy, disposables);

  const realDocs = activeCase?.docs || [];
  const isIllustrative = realDocs.length === 0;
  const docs = isIllustrative
    ? [
        { id: 'd1', title: 'Primary Filing Record', provider: 'Public Registry', category: 'primary_record', text: 'x'.repeat(3200), date: 'Sample', url: '', ret: 'full' as const, extracted: true },
        { id: 'd2', title: 'Peer-Reviewed Study', provider: 'OpenAlex', category: 'academic', text: 'x'.repeat(2100), date: 'Sample', url: '', ret: 'abstract' as const, extracted: true },
        { id: 'd3', title: 'Wire News Article', provider: 'Public Broadcaster', category: 'impartial_wire', text: 'x'.repeat(1200), date: 'Sample', url: '', ret: 'snippet' as const, extracted: false },
        { id: 'd4', title: 'Manual PDF Dossier', provider: 'Uploaded File', category: 'manual', text: 'x'.repeat(2800), date: 'Sample', url: '', ret: 'full' as const, extracted: true },
      ]
    : realDocs.slice(0, 12);

  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(docs.length))));
  const rows = Math.ceil(docs.length / cols);

  docs.forEach((d, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = (col - (cols - 1) / 2) * 2.5 * opts.spread;
    const z = (row - (rows - 1) / 2) * 2.5 * opts.spread;
    const baseY = -1.98;

    const accent =
      d.category === 'primary_record'
        ? 0x10b981
        : d.category === 'academic'
        ? 0x3b82f6
        : d.category === 'impartial_wire' || d.category === 'public_broadcaster'
        ? 0x22d3ee
        : 0xf59e0b;
    const hexStr = '#' + accent.toString(16).padStart(6, '0');

    // Cutaway multi-layer stack: Metadata, Text Density, Quotes/Extracted, Verification Cap
    const textLen = d.text?.length || 0;
    const layerCount = d.ret === 'full' ? 4 : d.ret === 'abstract' ? 3 : 2;
    const slabW = 1.45;
    const slabD = 1.1;
    const layerGap = 0.42;

    const grp = new THREE.Group();
    grp.position.set(x, baseY, z);

    // Base plate
    const bGeom = track(disposables, new THREE.BoxGeometry(slabW + 0.16, 0.1, slabD + 0.16));
    const bMat = track(disposables, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.5 }));
    const bMesh = new THREE.Mesh(bGeom, bMat);
    bMesh.position.y = 0.05;
    grp.add(bMesh);

    // Four vertical corner spine pins (architectural cutaway framing)
    const totalH = layerCount * layerGap + 0.35;
    const pinGeom = track(disposables, new THREE.CylinderGeometry(0.025, 0.025, totalH, 8));
    const pinMat = track(disposables, new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }));
    [
      [-slabW / 2, -slabD / 2],
      [slabW / 2, -slabD / 2],
      [-slabW / 2, slabD / 2],
      [slabW / 2, slabD / 2],
    ].forEach(([px, pz]) => {
      const pm = new THREE.Mesh(pinGeom, pinMat);
      pm.position.set(px, totalH / 2 + 0.08, pz);
      grp.add(pm);
    });

    for (let l = 0; l < layerCount; l++) {
      const y = 0.28 + l * layerGap;
      const isTop = l === layerCount - 1;
      const sGeom = track(disposables, new THREE.BoxGeometry(slabW - 0.1, isTop ? 0.12 : 0.16, slabD - 0.1));
      const sMat = isTop
        ? createGlassMat(accent, opts.reduced, disposables)
        : track(
            disposables,
            new THREE.MeshStandardMaterial({
              color: l === 0 ? 0x0f172a : l === 1 ? accent : 0x334155,
              emissive: l === 1 ? accent : 0x000000,
              emissiveIntensity: l === 1 ? 0.28 : 0,
              roughness: l === 0 ? 0.65 : 0.35,
              metalness: 0.4,
            })
          );
      const slab = new THREE.Mesh(sGeom, sMat);
      slab.position.y = y;
      slab.castShadow = !opts.reduced;
      slab.receiveShadow = !opts.reduced;
      grp.add(slab);

      registerInteractive(
        slab,
        {
          title: d.title,
          type: `Document Stack · ${d.category}`,
          details: `Provider: ${d.provider || 'Unknown'}\nRetrieval Depth: ${d.ret || 'headline'} (${layerCount} inspected layers)\nText Length: ${textLen.toLocaleString()} chars\nExtracted: ${d.extracted ? 'Yes' : 'Not yet'}\nDate: ${d.date || 'Undated'}`,
          evidenceStatus: isIllustrative ? 'illustrative' : d.ret === 'full' ? 'supported' : 'proposed',
          sourcesCount: 1,
          destinationTab: 'sources',
        },
        interactiveObjects,
        itemDataMap
      );
    }

    scene.add(grp);
    addLabel(
      scene,
      labels,
      opts.showLabels,
      new THREE.Vector3(x, baseY + totalH + 0.2, z),
      0.42,
      d.title,
      `${d.ret || 'headline'} · ${layerCount} layers`,
      hexStr,
      opts.maxAnisotropy,
      disposables
    );
  });

  return {
    interactiveObjects,
    itemDataMap,
    pulses,
    labels,
    disposables,
    cameraPreset: { pos: [6.8, 5.2, 8.8], target: [0, -0.5, 0] },
    isIllustrative,
    legend: [
      { color: '#10b981', label: 'Primary Record', style: 'solid' },
      { color: '#3b82f6', label: 'Academic Source', style: 'solid' },
      { color: '#22d3ee', label: 'Impartial Wire / Broadcaster', style: 'solid' },
      { color: '#f59e0b', label: 'Manual / Uncategorised · Stack height = depth', style: 'solid' },
    ],
  };
}

// ============================================================================
// 5. Isometric Brain & Nervous System Diorama (Glowing Traces + Glass Monoliths)
// ============================================================================
export function buildIsometricArchitecture(
  scene: THREE.Scene,
  _activeCase: InvestigationCase | null,
  opts: { spread: number; showLabels: boolean; reduced: boolean; maxAnisotropy: number }
): BuiltSceneContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveObjects: THREE.Object3D[] = [];
  const itemDataMap = new Map<THREE.Object3D, SceneItemRecord>();
  const pulses: AnimatedPulse[] = [];
  const labels: SceneLabelEntry[] = [];

  // Dark brushed isometric motherboard deck
  createStudioFloor(scene, 9.2 * opts.spread, -0.5, opts.reduced, opts.maxAnisotropy, disposables);

  // Explicit isometric pipeline layout (Input -> Ingestion -> Verification -> Analysis -> Memory -> Governance)
  const layout: Array<{ id: IntelligenceServiceId; gx: number; gz: number; h: number }> = [
    { id: 'forager', gx: -2, gz: -1.1, h: 1.0 },
    { id: 'scav', gx: -0.6, gz: -1.1, h: 1.35 },
    { id: 'memory_vault', gx: -0.6, gz: 0.7, h: 1.6 },
    { id: 'ascent', gx: 0.9, gz: -1.35, h: 1.15 },
    { id: 'panoptic', gx: 0.9, gz: 0, h: 1.25 },
    { id: 'corvus', gx: 0.9, gz: 1.35, h: 1.15 },
    { id: 'wit', gx: -2, gz: 0.7, h: 0.95 },
    { id: 'education', gx: 2.3, gz: -1.0, h: 0.9 },
    { id: 'business', gx: 2.3, gz: 0.25, h: 0.9 },
    { id: 'creation', gx: 2.3, gz: 1.45, h: 0.9 },
  ];

  const posMap = new Map<IntelligenceServiceId, THREE.Vector3>();
  const deckY = -0.48;

  const roleColor = (role: string) =>
    role === 'Governance'
      ? 0xf97316
      : role === 'Attention'
      ? 0x22d3ee
      : role === 'Feedback'
      ? 0x10b981
      : role === 'Memory'
      ? 0xf59e0b
      : role === 'Learning'
      ? 0xa855f7
      : role === 'Coordination'
      ? 0x3b82f6
      : 0x6366f1;

  layout.forEach(({ id, gx, gz, h }) => {
    const svc = INTELLIGENCE_SERVICES[id];
    if (!svc) return;
    const x = gx * 2.15 * opts.spread;
    const z = gz * 2.1 * opts.spread;
    const col = roleColor(svc.nervousRole);
    const hexStr = '#' + col.toString(16).padStart(6, '0');
    posMap.set(id, new THREE.Vector3(x, deckY + 0.14, z));

    const grp = new THREE.Group();
    grp.position.set(x, deckY, z);

    // 1. Recessed metallic pedestal
    const pedGeom = track(
      disposables,
      new THREE.ExtrudeGeometry(createRoundedRectShape(1.5, 1.25, 0.14), {
        depth: 0.24,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      })
    );
    pedGeom.rotateX(-Math.PI / 2);
    const pedMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.72, roughness: 0.42 })
    );
    const ped = new THREE.Mesh(pedGeom, pedMat);
    ped.castShadow = !opts.reduced;
    ped.receiveShadow = !opts.reduced;
    grp.add(ped);

    // 2. Glowing base trim ring
    const trimGeom = track(disposables, new THREE.BoxGeometry(1.56, 0.045, 1.3));
    const trimMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.2 })
    );
    const trim = new THREE.Mesh(trimGeom, trimMat);
    trim.position.y = 0.26;
    grp.add(trim);

    // 3. Translucent smoked glass server core
    const glassGeom = track(disposables, new THREE.BoxGeometry(1.18, h, 0.94));
    const glassMat = createGlassMat(col, opts.reduced, disposables);
    const glass = new THREE.Mesh(glassGeom, glassMat);
    glass.position.y = 0.28 + h / 2;
    grp.add(glass);

    // 4. Inner glowing processor die core
    const dieGeom = track(disposables, new THREE.BoxGeometry(0.56, h * 0.56, 0.42));
    const dieMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.18 })
    );
    const die = new THREE.Mesh(dieGeom, dieMat);
    die.position.y = 0.28 + h / 2;
    grp.add(die);

    // 5. Anodized top cap plate
    const capGeom = track(disposables, new THREE.BoxGeometry(1.26, 0.12, 1.02));
    const capMat = track(
      disposables,
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.22 })
    );
    const cap = new THREE.Mesh(capGeom, capMat);
    cap.position.y = 0.28 + h + 0.06;
    cap.castShadow = !opts.reduced;
    grp.add(cap);

    scene.add(grp);

    const record: SceneItemRecord = {
      title: svc.displayName,
      type: `CAIS Service · ${svc.nervousRole}`,
      details: `Responsibility: ${svc.responsibility}\n\nInput Contract: ${svc.inputContract}\nOutput Contract: ${svc.outputContract}\n\nBudget: ${svc.resourceLimits.maxDocsPerPass} docs · ${svc.resourceLimits.timeoutMs}ms\nEvaluator: ${svc.evaluatorName}`,
      evidenceStatus: 'supported',
      destinationTab: 'upgrades',
    };
    registerInteractive(ped, record, interactiveObjects, itemDataMap);
    registerInteractive(glass, record, interactiveObjects, itemDataMap);
    registerInteractive(cap, record, interactiveObjects, itemDataMap);

    addLabel(
      scene,
      labels,
      opts.showLabels,
      new THREE.Vector3(x, deckY + 0.36 + h, z),
      0.55,
      svc.id.toUpperCase().replace('_', ' '),
      svc.nervousRole,
      hexStr,
      opts.maxAnisotropy,
      disposables
    );
  });

  // Orthogonal right-angle glowing circuit traces connecting real CAIS stages
  const routes: Array<[IntelligenceServiceId, IntelligenceServiceId, number]> = [
    ['forager', 'scav', 0x22d3ee],
    ['forager', 'wit', 0xf97316],
    ['scav', 'memory_vault', 0xf59e0b],
    ['scav', 'ascent', 0x6366f1],
    ['scav', 'panoptic', 0xf97316],
    ['scav', 'corvus', 0xa855f7],
    ['wit', 'memory_vault', 0xf59e0b],
    ['memory_vault', 'panoptic', 0x10b981],
    ['ascent', 'education', 0x3b82f6],
    ['panoptic', 'business', 0x10b981],
    ['corvus', 'creation', 0xa855f7],
  ];

  routes.forEach(([fromId, toId, color]) => {
    const a = posMap.get(fromId);
    const b = posMap.get(toId);
    if (!a || !b) return;
    const midX = (a.x + b.x) * 0.5;
    const p1 = new THREE.Vector3(a.x, deckY + 0.08, a.z);
    const p2 = new THREE.Vector3(midX, deckY + 0.08, a.z);
    const p3 = new THREE.Vector3(midX, deckY + 0.08, b.z);
    const p4 = new THREE.Vector3(b.x, deckY + 0.08, b.z);

    const curve = new THREE.CatmullRomCurve3([p1, p2, p3, p4], false, 'catmullrom', 0.08);
    const tGeom = track(disposables, new THREE.TubeGeometry(curve, 24, 0.045, 6, false));
    const tMat = track(
      disposables,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.6,
      })
    );
    scene.add(new THREE.Mesh(tGeom, tMat));

    if (!opts.reduced) {
      const pGeom = track(disposables, new THREE.SphereGeometry(0.09, 8, 8));
      const pMat = track(disposables, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const pMesh = new THREE.Mesh(pGeom, pMat);
      scene.add(pMesh);
      pulses.push({ mesh: pMesh, curve, t: Math.random(), speed: 0.34 });
    }
  });

  return {
    interactiveObjects,
    itemDataMap,
    pulses,
    labels,
    disposables,
    cameraPreset: { pos: [7.8, 7.6, 10.6], target: [0.2, 0.2, 0] },
    isIllustrative: false,
    legend: [
      { color: '#6366f1', label: 'Processing (FORAGER / SCAV / PANOPTIC)', style: 'solid' },
      { color: '#f59e0b', label: 'Memory Vault', style: 'solid' },
      { color: '#f97316', label: 'Governance & Verification', style: 'solid' },
      { color: '#a855f7', label: 'Learning / Synthesis', style: 'solid' },
    ],
  };
}
