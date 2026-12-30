import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  FileText,
  Globe,
  Layers,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Table,
} from 'lucide-react';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import { computeGrade } from '../lib/scav.ts';
import { INTELLIGENCE_SERVICES } from '../lib/cognitiveArchitecture.ts';
import {
  buildDocumentCorpus,
  buildGeographicGlobe,
  buildIsometricArchitecture,
  buildRelationshipNetwork,
  buildSteppedChronology,
  type BuiltSceneContext,
  type Mode3D,
  type SceneItemRecord,
} from '../lib/scavenger3dBuilders.ts';

export type { Mode3D };

interface Scavenger3DHubProps {
  activeCase: InvestigationCase | null;
  initialMode?: Mode3D;
  defaultPowerSaver?: boolean;
  onNavigate: (tab: TabKey, opts?: any) => void;
}

const MODE_META: Record<
  Mode3D,
  { title: string; shortLabel: string; subtitle: string; icon: any; defaultTab: TabKey; badge: string }
> = {
  network: {
    title: 'Evidence & Relationship Networks',
    shortLabel: 'Relationships',
    subtitle: 'Composite 3D graph distinguishing supported links from unverified hypotheses and contested claims.',
    icon: Scale,
    defaultTab: 'evidence',
    badge: 'SCAV 10 Topology',
  },
  globe: {
    title: 'Geographic Intelligence & Mapping',
    shortLabel: 'Globe',
    subtitle: '3D PBR globe with procedural landmasses, beacon pins, and curved great-circle network arcs.',
    icon: Globe,
    defaultTab: 'globe',
    badge: 'Planetary Arcs',
  },
  chronology: {
    title: 'Chronology & Squeeze Through',
    shortLabel: 'Chronology',
    subtitle: 'Stepped 3D timeline highlighting documented transitions and missing evidentiary links.',
    icon: Calendar,
    defaultTab: 'chronology',
    badge: 'Stepped Timeline',
  },
  corpus: {
    title: 'Document & Information Structures',
    shortLabel: 'Documents',
    subtitle: 'Layered cutaway document stacks showing source category and retrieval inspection depth.',
    icon: FileText,
    defaultTab: 'sources',
    badge: 'Cutaway Stacks',
  },
  architecture: {
    title: 'Brain & Nervous System Diorama',
    shortLabel: 'Architecture',
    subtitle: 'Isometric CAIS service monoliths linked by glowing circuit traces and animated data pulses.',
    icon: Cpu,
    defaultTab: 'upgrades',
    badge: 'CAIS Isometric',
  },
};

const _scratchPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Scavenger3DHub: React.FC<Scavenger3DHubProps> = ({
  activeCase,
  initialMode = 'network',
  defaultPowerSaver = true,
  onNavigate,
}) => {
  const [activeMode, setActiveMode] = useState<Mode3D>(initialMode);
  const [viewFormat, setViewFormat] = useState<'3d' | '2d_accessible'>('2d_accessible');
  const [controlsCollapsed, setControlsCollapsed] = useState(true);
  const [hoveredInfo, setHoveredInfo] = useState<{ title: string; subtitle?: string } | null>(null);
  const [selectedItem, setSelectedItem] = useState<SceneItemRecord | null>(null);
  const [legend, setLegend] = useState<Array<{ color: string; label: string; style?: 'solid' | 'dashed' }>>([]);
  const [isIllustrative, setIsIllustrative] = useState(false);

  const [spreadMultiplier, setSpreadMultiplier] = useState(1.1);
  const [autoRotate, setAutoRotate] = useState(!defaultPowerSaver);
  const [showLabels, setShowLabels] = useState(true);
  const [zeroOcclusionFade, setZeroOcclusionFade] = useState(true);
  const [powerSaverMode, setPowerSaverMode] = useState(defaultPowerSaver);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraPresetRef = useRef<{ pos: [number, number, number]; target: [number, number, number] }>({
    pos: [0, 3.6, 10.5],
    target: [0, 0, 0],
  });
  const animTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // Refs for live toggles so changing spin/fade never tears down the WebGL context
  const autoRotateRef = useRef(autoRotate);
  const zeroOcclusionRef = useRef(zeroOcclusionFade);
  useEffect(() => { autoRotateRef.current = autoRotate; }, [autoRotate]);
  useEffect(() => { zeroOcclusionRef.current = zeroOcclusionFade; }, [zeroOcclusionFade]);

  const isSoftwareGl = useRef(detectSoftwareGl()).current;

  useEffect(() => {
    if (initialMode) setActiveMode(initialMode);
  }, [initialMode]);

  // Keyboard shortcut 'H' to toggle Zen/Cinema mode dock collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') {
        setControlsCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (viewFormat !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 580;
    const reduced = isSoftwareGl || powerSaverMode;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.022);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 140);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !reduced,
      powerPreference: reduced ? 'default' : 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(reduced ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !reduced;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 36;
    controls.minDistance = 2.8;
    controlsRef.current = controls;

    // Cancel any scripted camera transition the moment the user takes control
    const cancelCamAnim = () => {
      animTargetRef.current = null;
    };
    controls.addEventListener('start', cancelCamAnim);

    // Balanced 3-point warm/cool studio lighting + RoomEnvironment IBL on every device
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.8);
    keyLight.position.set(10, 14, 9);
    keyLight.castShadow = !reduced;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-10, 7, -9);
    scene.add(rimLight);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.72);
    scene.add(hemi);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();

    // Build active domain scene using dedicated procedural builder module
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const opts = { spread: spreadMultiplier, showLabels, reduced, maxAnisotropy: maxAniso };
    let built: BuiltSceneContext;
    if (activeMode === 'globe') {
      built = buildGeographicGlobe(scene, activeCase, opts);
    } else if (activeMode === 'chronology') {
      built = buildSteppedChronology(scene, activeCase, opts);
    } else if (activeMode === 'corpus') {
      built = buildDocumentCorpus(scene, activeCase, opts);
    } else if (activeMode === 'architecture') {
      built = buildIsometricArchitecture(scene, activeCase, opts);
    } else {
      built = buildRelationshipNetwork(scene, activeCase, opts);
    }

    setLegend(built.legend);
    setIsIllustrative(built.isIllustrative);
    cameraPresetRef.current = built.cameraPreset;
    camera.position.set(...built.cameraPreset.pos);
    controls.target.set(...built.cameraPreset.target);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Throttled Raycasting (hover & inspect)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let lastHoverCheck = 0;

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(built.interactiveObjects, false);
      if (hits.length > 0) {
        const data = built.itemDataMap.get(hits[0].object);
        if (data) {
          setHoveredInfo({ title: data.title, subtitle: data.type });
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      setHoveredInfo(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(built.interactiveObjects, false);
      if (hits.length > 0) {
        const data = built.itemDataMap.get(hits[0].object);
        if (data) setSelectedItem(data);
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('click', onClick);

    // Frame loop with software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(0.1, clock.getDelta());

      // Smooth damped camera preset reset
      if (animTargetRef.current) {
        const { pos, target } = animTargetRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, 6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, target.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, target.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, target.z, 6, delta);
        if (camera.position.distanceTo(pos) < 0.05) {
          animTargetRef.current = null;
        }
      }

      controls.update();

      if (autoRotateRef.current && !isSoftwareGl) {
        scene.rotation.y += delta * 0.04;
      }

      // Advance animated signal pulses along curves (zero GC)
      if (!reduced) {
        for (let i = 0; i < built.pulses.length; i++) {
          const p = built.pulses[i];
          p.t = (p.t + delta * p.speed) % 1;
          p.curve.getPoint(p.t, p.mesh.position);
        }
      }

      // Zero-occlusion distance-based billboard label fading
      const fadeEnabled = zeroOcclusionRef.current;
      for (let i = 0; i < built.labels.length; i++) {
        const entry = built.labels[i];
        _scratchPos.copy(entry.sprite.position);
        _scratchPos.applyMatrix4(scene.matrixWorld);
        const dist = camera.position.distanceTo(_scratchPos);
        const mat = entry.sprite.material as THREE.SpriteMaterial;
        if (!fadeEnabled) {
          mat.opacity = 0.94;
        } else {
          // Smoothly fade far labels so they never clutter zoomed-out overviews
          mat.opacity = THREE.MathUtils.clamp(1.35 - (dist - 7) / 14, 0.18, 0.96);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', cancelCamAnim);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('click', onClick);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      envTex.dispose();
      built.disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore already-disposed resources
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      container.innerHTML = '';
      scene.clear();
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [activeMode, activeCase, spreadMultiplier, showLabels, powerSaverMode, viewFormat, isSoftwareGl]);

  const currentMeta = MODE_META[activeMode];
  const ModeIcon = currentMeta.icon;

  const handleResetCamera = () => {
    const preset = cameraPresetRef.current;
    if (sceneRef.current) {
      sceneRef.current.rotation.y = 0;
    }
    if (isSoftwareGl && cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(...preset.pos);
      controlsRef.current.target.set(...preset.target);
      controlsRef.current.update();
    } else {
      animTargetRef.current = {
        pos: new THREE.Vector3(...preset.pos),
        target: new THREE.Vector3(...preset.target),
      };
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Studio Header */}
      <section className="p-4 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="font-mono uppercase tracking-wider text-[#2962FF] dark:text-[#60A5FA]">
                {currentMeta.badge}
              </span>
              <span>·</span>
              <span>Optional Three.js PBR Engine</span>
              {isIllustrative && (
                <>
                  <span>·</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    Illustrative preview (no case data yet)
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ModeIcon className="w-5 h-5 text-[#2962FF]" />
              {currentMeta.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {currentMeta.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-[#2A2E39] p-0.5 bg-slate-100 dark:bg-[#131722] max-w-full">
              <button
                type="button"
                onClick={() => setViewFormat('2d_accessible')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-colors min-h-[36px] ${
                  viewFormat === '2d_accessible'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>Simple 2D View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewFormat('3d')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-colors min-h-[36px] ${
                  viewFormat === '3d'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{viewFormat === '3d' ? '3D Open' : 'Open 3D View'}</span>
              </button>
            </div>

            {viewFormat === '3d' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedItem(null);
                  setViewFormat('2d_accessible');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 min-h-[36px]"
              >
                <span>Close 3D &amp; Free RAM</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate(currentMeta.defaultTab)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[36px]"
            >
              <Eye className="w-3.5 h-3.5 text-[#2962FF]" />
              <span>Native 2D Tab</span>
            </button>
          </div>
        </div>

        {/* 5 Domain Switchers */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-[#2A2E39] flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
          {(Object.keys(MODE_META) as Mode3D[]).map((m) => {
            const meta = MODE_META[m];
            const Icon = meta.icon;
            const active = activeMode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setActiveMode(m);
                  setSelectedItem(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors min-h-[36px] ${
                  active
                    ? 'bg-[#2962FF] text-white font-semibold'
                    : 'bg-slate-50 dark:bg-[#131722] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#2A2E39] hover:border-[#2962FF]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 3D Viewport (Unobstructed Center; No backdrop-filter over WebGL) */}
      {viewFormat === '3d' ? (
        <div className="relative w-full h-[360px] sm:h-[500px] lg:h-[600px] bg-[#090d16] rounded-2xl overflow-hidden border border-slate-800">
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Minimal Top-Left Epistemic Grounding Tag (solid rgba, zero blur, no pulse dot) */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5 pointer-events-none z-10">
            <div className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-100 border border-slate-700/90 bg-[#0d121d]/95 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isIllustrative ? 'Illustrative preview (empty case)' : 'Real case records only'}</span>
            </div>
            {isSoftwareGl && (
              <div className="px-2.5 py-1 rounded-md text-[11px] font-medium text-amber-200 border border-amber-700/60 bg-[#271b08]/95">
                Software WebGL Mode
              </div>
            )}
          </div>

          {/* Minimal Hover Pill (Top Center) */}
          {hoveredInfo && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md text-[11px] font-medium text-white border border-cyan-500/50 bg-[#0d121d]/95 pointer-events-none z-10 whitespace-nowrap max-w-[85vw] truncate">
              {hoveredInfo.title}
              {hoveredInfo.subtitle ? <span className="text-slate-400"> · {hoveredInfo.subtitle}</span> : null}
            </div>
          )}

          {/* Selected Item Inspector (Docked cleanly bottom-left above dock, never covers center) */}
          {selectedItem && (
            <div className="absolute bottom-24 left-3 w-80 max-w-[calc(100%-1.5rem)] p-3.5 rounded-xl border border-slate-700 bg-[#0f1623]/95 z-20 space-y-2 text-xs text-slate-200 shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-cyan-400 truncate">
                    {selectedItem.type}
                  </div>
                  <div className="font-semibold text-white text-sm truncate">{selectedItem.title}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="px-1.5 py-0.5 text-slate-400 hover:text-white rounded"
                  aria-label="Close inspector"
                >
                  ✕
                </button>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-300 max-h-36 overflow-y-auto text-[11px]">
                {selectedItem.details}
              </p>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  {selectedItem.evidenceStatus === 'missing'
                    ? 'Gap flagged — do not assume causation'
                    : selectedItem.evidenceStatus === 'illustrative'
                    ? 'Sample placeholder node'
                    : selectedItem.sourcesCount !== undefined
                    ? `${selectedItem.sourcesCount} linked source(s)`
                    : 'Active module'}
                </span>
                {selectedItem.destinationTab && (
                  <button
                    type="button"
                    onClick={() => onNavigate(selectedItem.destinationTab!)}
                    className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:underline"
                  >
                    <span>Open 2D</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Unified Collapsible Bottom Control Dock */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(940px,95%)] rounded-xl border border-slate-700/90 bg-[#0d121d]/95 p-3 z-10 text-xs text-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-white text-xs">
                <Sliders className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Controls &amp; Legend</span>
                <span className="hidden sm:inline text-[10px] font-mono text-slate-400">(Press H to toggle)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetCamera}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setControlsCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium"
                >
                  {controlsCollapsed ? (
                    <>
                      <span>Show Controls</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Hide Controls</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {!controlsCollapsed && (
              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Spacing (zero-overlap)</span>
                      <span className="text-white font-mono">{spreadMultiplier.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.7"
                      max="2.0"
                      step="0.1"
                      value={spreadMultiplier}
                      onChange={(e) => setSpreadMultiplier(parseFloat(e.target.value))}
                      className="w-full accent-[#2962FF] h-1.5 bg-slate-800 rounded cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-1 text-slate-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLabels}
                        onChange={(e) => setShowLabels(e.target.checked)}
                        className="rounded border-slate-600 text-[#2962FF]"
                      />
                      <span>Labels</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={zeroOcclusionFade}
                        onChange={(e) => setZeroOcclusionFade(e.target.checked)}
                        className="rounded border-slate-600 text-[#2962FF]"
                      />
                      <span>Distance-fade labels</span>
                    </label>
                  </div>

                  <div className="flex flex-col gap-1 text-slate-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoRotate}
                        onChange={(e) => setAutoRotate(e.target.checked)}
                        className="rounded border-slate-600 text-[#2962FF]"
                      />
                      <span>Idle rotation</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={powerSaverMode}
                        onChange={(e) => setPowerSaverMode(e.target.checked)}
                        className="rounded border-slate-600 text-[#2962FF]"
                      />
                      <span>Low-end Android saver</span>
                    </label>
                  </div>

                  <div className="text-slate-400 leading-relaxed">
                    <div className="font-medium text-slate-200">Interact</div>
                    <div>Drag to rotate · Scroll/pinch to zoom · Click any object to inspect</div>
                  </div>
                </div>

                {/* Mode Legend */}
                {legend.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-800/80 text-[11px] text-slate-300">
                    {legend.map((item) => (
                      <span key={item.label} className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block w-3.5 h-0.5 rounded-full"
                          style={{
                            backgroundColor: item.style === 'dashed' ? 'transparent' : item.color,
                            borderTop: item.style === 'dashed' ? `2px dashed ${item.color}` : 'none',
                          }}
                        />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Accessible 2D Alternative Table View */
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Table className="w-4 h-4 text-[#2962FF]" />
                Accessible 2D View · {currentMeta.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                High-contrast, screen-reader-friendly table matching the exact records rendered in 3D.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewFormat('3d')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2962FF] text-white"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Return to 3D</span>
            </button>
          </div>

          {activeMode === 'network' && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 dark:border-[#2A2E39] rounded-xl">
                <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-50 dark:bg-[#131722] text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-[#2A2E39]">
                    <tr>
                      <th className="p-3">From</th>
                      <th className="p-3">Relationship</th>
                      <th className="p-3">To</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]">
                    {(activeCase?.edges || []).length === 0 ? (
                      <tr><td colSpan={5} className="p-4 text-slate-500">No documented edges in active case yet.</td></tr>
                    ) : (
                      (activeCase?.edges || []).map((edge) => (
                        <tr key={edge.id}>
                          <td className="p-3 font-medium text-slate-900 dark:text-white">{edge.from}</td>
                          <td className="p-3 font-mono">{edge.rel.replace(/_/g, ' ')}</td>
                          <td className="p-3 font-medium text-slate-900 dark:text-white">{edge.to}</td>
                          <td className="p-3 capitalize">{edge.st}</td>
                          <td className="p-3 font-mono">{computeGrade(edge)}/7 ({edge.src.length} src · {edge.contra.length} contra)</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeMode === 'globe' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-[#2A2E39] rounded-xl">
              <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-[#131722] text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-[#2A2E39]">
                  <tr>
                    <th className="p-3">Region</th>
                    <th className="p-3">Country</th>
                    <th className="p-3">Actor</th>
                    <th className="p-3">Coordinates</th>
                    <th className="p-3">Interest</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]">
                  {(activeCase?.globalInterests?.regions || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-4 text-slate-500">No geographic pins saved yet. Add pins in the Globe tab.</td></tr>
                  ) : (
                    (activeCase?.globalInterests?.regions || []).map((r) => (
                      <tr key={r.id}>
                        <td className="p-3 font-medium text-slate-900 dark:text-white">{r.regionName}</td>
                        <td className="p-3">{r.country}</td>
                        <td className="p-3">{r.actorName}</td>
                        <td className="p-3 font-mono">{r.lat.toFixed(2)}, {r.lng.toFixed(2)}</td>
                        <td className="p-3">{r.interestTitle}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeMode === 'chronology' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-[#2A2E39] rounded-xl">
              <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-[#131722] text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-[#2A2E39]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Event / Bill</th>
                    <th className="p-3">Actors</th>
                    <th className="p-3">Link Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]">
                  {(activeCase?.events || []).map((ev) => (
                    <tr key={ev.id}>
                      <td className="p-3 font-mono">{ev.date || 'Undated'}</td>
                      <td className="p-3 font-medium text-slate-900 dark:text-white">{ev.title}</td>
                      <td className="p-3">{ev.actors || '—'}</td>
                      <td className="p-3">
                        {ev.source || ev.url ? (
                          <span className="text-emerald-600 dark:text-emerald-400">Source linked</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <ShieldAlert className="w-3 h-3" /> Missing source
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {(activeCase?.squeeze || []).map((sq) => (
                    <tr key={sq.id}>
                      <td className="p-3 font-mono">{sq.entryDate || sq.lobbyDate || 'Squeeze'}</td>
                      <td className="p-3 font-medium text-slate-900 dark:text-white">{sq.bill}</td>
                      <td className="p-3">{sq.actor}</td>
                      <td className="p-3">
                        {sq.linkEvidence ? (
                          <span className="text-emerald-600 dark:text-emerald-400">Link documented</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <ShieldAlert className="w-3 h-3" /> Missing causal link
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeMode === 'corpus' && (
            <div className="overflow-x-auto border border-slate-200 dark:border-[#2A2E39] rounded-xl">
              <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-[#131722] text-[11px] uppercase text-slate-500 border-b border-slate-200 dark:border-[#2A2E39]">
                  <tr>
                    <th className="p-3">Title</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Depth</th>
                    <th className="p-3">Provider</th>
                    <th className="p-3">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#2A2E39]">
                  {(activeCase?.docs || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-4 text-slate-500">No source documents ingested yet.</td></tr>
                  ) : (
                    (activeCase?.docs || []).map((d) => (
                      <tr key={d.id}>
                        <td className="p-3 font-medium text-slate-900 dark:text-white">{d.title}</td>
                        <td className="p-3 capitalize">{d.category || 'manual'}</td>
                        <td className="p-3 font-mono">{d.ret || 'headline'}</td>
                        <td className="p-3">{d.provider || '—'}</td>
                        <td className="p-3 font-mono">{(d.text?.length || 0).toLocaleString()} chars</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeMode === 'architecture' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.values(INTELLIGENCE_SERVICES).map((svc) => (
                <div
                  key={svc.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{svc.displayName}</span>
                    <span className="font-mono text-[10px] text-[#2962FF] dark:text-[#60A5FA]">{svc.nervousRole}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{svc.responsibility}</p>
                  <div className="text-[11px] font-mono text-slate-500 pt-1">
                    Budget: {svc.resourceLimits.maxDocsPerPass} docs · {svc.resourceLimits.timeoutMs}ms · Eval: {svc.evaluatorName}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
