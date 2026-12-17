import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type {
  InterestSector,
  RegionalConnection,
  RegionalInterest,
} from '../types/investigation.ts';
import { createGlobeTextures, latLngToVector3 } from '../lib/globeTextures.ts';

export const SECTOR_META: Record<
  InterestSector,
  { label: string; colorHex: string; colorNum: number }
> = {
  financial: { label: 'Financial / Funding', colorHex: '#d97706', colorNum: 0xd97706 },
  lobbying: { label: 'Lobbying / Influence', colorHex: '#dc2626', colorNum: 0xdc2626 },
  regulatory: { label: 'Regulatory / Statutory', colorHex: '#059669', colorNum: 0x059669 },
  contracting: { label: 'Contracting / Tender', colorHex: '#2563eb', colorNum: 0x2563eb },
  advisory: { label: 'Advisory / Think-Tank', colorHex: '#7c3aed', colorNum: 0x7c3aed },
  media_narrative: { label: 'Media / Narrative', colorHex: '#db2777', colorNum: 0xdb2777 },
  political: { label: 'Political / Diplomatic', colorHex: '#0891b2', colorNum: 0x0891b2 },
};

interface InteractiveGlobeCanvasProps {
  regions: RegionalInterest[];
  connections: RegionalConnection[];
  selectedRegionId: string | null;
  showArcs: boolean;
  onSelectRegion: (id: string) => void;
  onToggleArcs: () => void;
}

const GLOBE_RADIUS = 2.0;
const DEFAULT_CAMERA_DIST = 5.4;

// Pre-allocated math helpers (zero GC inside animation loop)
const _up = new THREE.Vector3(0, 1, 0);
const _targetDir = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export const InteractiveGlobeCanvas: React.FC<InteractiveGlobeCanvasProps> = ({
  regions,
  connections,
  selectedRegionId,
  showArcs,
  onSelectRegion,
  onToggleArcs,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredRegion, setHoveredRegion] = useState<RegionalInterest | null>(null);
  const [autoSpin, setAutoSpin] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const onSelectRef = useRef(onSelectRegion);
  onSelectRef.current = onSelectRegion;
  const regionsRef = useRef(regions);
  regionsRef.current = regions;
  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;

  const sceneApiRef = useRef<{
    rebuildData: (
      regs: RegionalInterest[],
      conns: RegionalConnection[],
      selectedId: string | null,
      arcs: boolean
    ) => void;
    flyToRegion: (reg: RegionalInterest) => void;
    resetView: () => void;
    setAutoSpin: (enabled: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const bgHex = 0x0b101b;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0.8, 1.8, DEFAULT_CAMERA_DIST);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Studio environment map for crisp metallic accents
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Warm key + cool hemisphere lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.85);
    keyLight.position.set(6, 5, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.7);
    rimLight.position.set(-6, -2, -5);
    scene.add(rimLight);

    // Globe Group
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createGlobeTextures(true, maxAniso);

    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: textures.map,
      roughnessMap: textures.roughnessMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.025,
      metalness: 0.08,
      roughness: 0.85,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // Subtle outer atmosphere shell (depthWrite: false, explicit renderOrder)
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.032, 48, 36);
    const atmoMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.085,
      roughness: 0.2,
      metalness: 0.0,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    atmoMesh.renderOrder = 2;
    globeGroup.add(atmoMesh);

    // Subtle equatorial & polar reference orbital ring
    const orbitRingGeo = new THREE.RingGeometry(GLOBE_RADIUS * 1.18, GLOBE_RADIUS * 1.186, 96);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    orbitRing.rotation.x = Math.PI / 2;
    globeGroup.add(orbitRing);

    // Instanced subtle starfield backdrop (no external textures)
    const starCount = 260;
    const starGeo = new THREE.OctahedronGeometry(0.022, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const starsMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i++) {
      const u = ((i * 73) % 1000) / 1000;
      const v = ((i * 197) % 1000) / 1000;
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 16 + (i % 7) * 1.4;
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      const s = 0.65 + (i % 5) * 0.2;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      starsMesh.setMatrixAt(i, dummy.matrix);
    }
    starsMesh.computeBoundingSphere();
    scene.add(starsMesh);

    const markersGroup = new THREE.Group();
    globeGroup.add(markersGroup);
    const arcsGroup = new THREE.Group();
    globeGroup.add(arcsGroup);

    const hitProxies: THREE.Mesh[] = [];

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.85;
    controls.maxDistance = 9.0;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.7;

    let cameraFlying = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (cameraFlying) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 5.5, dt);
          if (camera.position.distanceToSquared(_camGoal) < 0.0008) {
            camera.position.copy(_camGoal);
            cameraFlying = false;
          } else {
            renderDirty = true;
          }
        }

        if (autoSpinRef.current && !isSoftwareGl) {
          renderDirty = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('start', () => {
      cameraFlying = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    const rebuildData = (
      regs: RegionalInterest[],
      conns: RegionalConnection[],
      selectedId: string | null,
      arcs: boolean
    ) => {
      hitProxies.length = 0;
      disposeObjectTree(markersGroup);
      markersGroup.clear();
      disposeObjectTree(arcsGroup);
      arcsGroup.clear();

      const regionMap = new Map<string, RegionalInterest>();
      for (const reg of regs) {
        regionMap.set(reg.id, reg);
        const isSelected = reg.id === selectedId;
        const sectorColor = SECTOR_META[reg.sector]?.colorNum ?? 0x3b82f6;
        const surfacePos = latLngToVector3(reg.lat, reg.lng, GLOBE_RADIUS);
        const normal = surfacePos.clone().normalize();

        const markerGroup = new THREE.Group();
        markerGroup.position.copy(surfacePos);
        markerGroup.quaternion.setFromUnitVectors(_up, normal);

        // Part 1: Surface anchor base ring (flush to sphere)
        const ringRadius = isSelected ? 0.095 : 0.068;
        const baseRingGeo = new THREE.RingGeometry(ringRadius * 0.52, ringRadius, 24);
        const baseRingMat = new THREE.MeshBasicMaterial({
          color: isSelected ? 0xffffff : sectorColor,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.008;
        markerGroup.add(baseRing);

        // Part 2: Evidence-level scaled vertical mast
        const mastHeight = 0.1 + reg.evidenceLevel * 0.045;
        const mastGeo = new THREE.CylinderGeometry(0.011, 0.017, mastHeight, 10);
        const mastMat = new THREE.MeshStandardMaterial({
          color: sectorColor,
          roughness: 0.35,
          metalness: 0.6,
          emissive: sectorColor,
          emissiveIntensity: isSelected ? 0.45 : 0.18,
        });
        const mast = new THREE.Mesh(mastGeo, mastMat);
        mast.position.y = mastHeight / 2;
        markerGroup.add(mast);

        // Part 3: Beacon cap + optional selection halo
        const headGeo = new THREE.OctahedronGeometry(isSelected ? 0.056 : 0.04, 0);
        const headMat = new THREE.MeshStandardMaterial({
          color: isSelected ? 0xffffff : sectorColor,
          roughness: 0.2,
          metalness: 0.75,
          emissive: sectorColor,
          emissiveIntensity: isSelected ? 0.7 : 0.3,
        });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.y = mastHeight + 0.032;
        markerGroup.add(head);

        if (isSelected) {
          const haloGeo = new THREE.TorusGeometry(0.095, 0.009, 10, 32);
          const haloMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd });
          const halo = new THREE.Mesh(haloGeo, haloMat);
          halo.rotation.x = Math.PI / 2;
          halo.position.y = mastHeight + 0.032;
          markerGroup.add(halo);
        }

        // Invisible simplified raycast hit proxy on layer 1
        const hitGeo = new THREE.SphereGeometry(0.14, 10, 8);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.y = mastHeight * 0.65;
        hitMesh.layers.set(1);
        hitMesh.userData.regionId = reg.id;
        markerGroup.add(hitMesh);
        hitProxies.push(hitMesh);

        markersGroup.add(markerGroup);
      }

      if (arcs) {
        for (const conn of conns) {
          const from = regionMap.get(conn.fromRegionId);
          const to = regionMap.get(conn.toRegionId);
          if (!from || !to) continue;

          const start = latLngToVector3(from.lat, from.lng, GLOBE_RADIUS + 0.02);
          const end = latLngToVector3(to.lat, to.lng, GLOBE_RADIUS + 0.02);
          const dist = start.distanceTo(end);
          const mid = start.clone().add(end).multiplyScalar(0.5);
          const altitude = GLOBE_RADIUS + Math.min(1.15, 0.25 + dist * 0.34);
          mid.normalize().multiplyScalar(altitude);

          const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
          const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.011, 6, false);
          const isHighlighted =
            selectedId &&
            (conn.fromRegionId === selectedId || conn.toRegionId === selectedId);
          const tubeMat = new THREE.MeshStandardMaterial({
            color: isHighlighted ? 0x60a5fa : 0x38bdf8,
            roughness: 0.35,
            metalness: 0.3,
            emissive: isHighlighted ? 0x3b82f6 : 0x0284c7,
            emissiveIntensity: isHighlighted ? 0.65 : 0.2,
            transparent: true,
            opacity: isHighlighted ? 0.95 : 0.45,
          });
          const tube = new THREE.Mesh(tubeGeo, tubeMat);
          arcsGroup.add(tube);
        }
      }

      requestRender();
    };

    const flyToRegion = (reg: RegionalInterest) => {
      latLngToVector3(reg.lat, reg.lng, 1, _targetDir);
      const currentDist = Math.max(3.3, Math.min(5.8, camera.position.length()));
      _camGoal.copy(_targetDir).multiplyScalar(currentDist);
      cameraFlying = true;
      requestRender();
    };

    const resetView = () => {
      _camGoal.set(0.8, 1.8, DEFAULT_CAMERA_DIST);
      cameraFlying = true;
      requestRender();
    };

    const setAutoSpinEnabled = (enabled: boolean) => {
      controls.autoRotate = !isSoftwareGl && enabled;
      requestRender();
    };

    sceneApiRef.current = {
      rebuildData,
      flyToRegion,
      resetView,
      setAutoSpin: setAutoSpinEnabled,
    };

    // Raycasting setup (restricted to layer 1 proxy spheres)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let lastHoverCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Ignore orbit drag
      updatePointer(e);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const regId = String(hits[0].object.userData.regionId || '');
        if (regId) onSelectRef.current(regId);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      updatePointer(e);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const regId = String(hits[0].object.userData.regionId || '');
        const found = regionsRef.current.find((r) => r.id === regId) || null;
        setHoveredRegion(found);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredRegion(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';
    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointermove', handlePointerMove);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointermove', handlePointerMove);
      controls.dispose();
      textures.map.dispose();
      textures.roughnessMap.dispose();
      textures.bumpMap.dispose();
      envTarget.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Sync markers, arcs, and fly camera when selection or filters change
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.rebuildData(regions, connections, selectedRegionId, showArcs);
    if (selectedRegionId) {
      const target = regions.find((r) => r.id === selectedRegionId);
      if (target) api.flyToRegion(target);
    }
  }, [regions, connections, selectedRegionId, showArcs]);

  useEffect(() => {
    sceneApiRef.current?.setAutoSpin(autoSpin);
  }, [autoSpin]);

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] rounded-lg overflow-hidden border border-stone-200 dark:border-zinc-800 bg-[#0b101b]">
      {/* Dedicated empty WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Title / Hover Readout (no blur over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-3">
        <div className="px-3 py-1.5 rounded bg-[#0f172a]/90 border border-slate-700/80 text-xs text-slate-200">
          <span className="font-semibold">Global Operating Regions</span>
          <span className="text-slate-400"> · Drag to rotate · Click marker to inspect</span>
        </div>
        {hoveredRegion && (
          <div className="px-3 py-1.5 rounded bg-[#0f172a]/95 border border-blue-500/70 text-xs text-slate-100 max-w-xs truncate">
            <span className="font-semibold">{hoveredRegion.regionName}</span>
            <span className="text-slate-300"> — {hoveredRegion.interestTitle}</span>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Center Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(640px,94%)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="px-3 py-1 rounded-t bg-[#0f172a]/95 border border-b-0 border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" />
              Show Globe Controls
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full px-3 py-2 rounded-lg bg-[#0f172a]/95 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoSpin((s) => !s)}
                className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                  autoSpin
                    ? 'bg-blue-700 border-blue-600 text-white'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {autoSpin ? 'Auto-Spin: On' : 'Auto-Spin: Off'}
              </button>
              <button
                type="button"
                onClick={onToggleArcs}
                className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                  showArcs
                    ? 'bg-blue-700 border-blue-600 text-white'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {showArcs ? 'Cross-Region Arcs: On' : 'Cross-Region Arcs: Off'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => sceneApiRef.current?.resetView()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white text-xs font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              Reset View
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
