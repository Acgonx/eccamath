import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, ChevronDown, ChevronUp, RotateCcw, Tag } from 'lucide-react';
import type { ChemicalAtom, ChemistryPayload, ExportBgMode, ToastMessage } from '../types/math';
import {
  formatFormalCharge,
  getElementMeta,
} from '../utils/chemistryEngine';

type Viewer3DStyle = 'ball-and-stick' | 'space-filling' | 'stick';

interface MoleculeViewer3DProps {
  molecule: ChemistryPayload;
  bgMode: ExportBgMode;
  onNotify: (type: ToastMessage['type'], title: string, description?: string) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.09)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSymbolSpriteTexture(symbol: string, textColor: string, bgHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 46, 0, Math.PI * 2);
    ctx.fillStyle = bgHex;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.stroke();

    ctx.font = '700 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.fillText(symbol, size / 2, size / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
        if (std.map) std.map.dispose();
        mat.dispose();
      }
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export function MoleculeViewer3D({ molecule, bgMode, onNotify }: MoleculeViewer3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [styleMode, setStyleMode] = useState<Viewer3DStyle>('ball-and-stick');
  const [showLabels, setShowLabels] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isSoftwareGlMode, setIsSoftwareGlMode] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [selectedAtom, setSelectedAtom] = useState<ChemicalAtom | null>(null);
  const autoRotateRef = useRef(autoRotate);

  // Refs for imperative actions (reset view, snapshot, style/label updates)
  const actionsRef = useRef<{
    resetCamera: () => void;
    capturePng: () => void;
    setAutoRotate: (enabled: boolean) => void;
  } | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    actionsRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setWebglError(null);
    setSelectedAtom(null);

    const isSoftwareGl = detectSoftwareWebGL();
    setIsSoftwareGlMode(isSoftwareGl);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Tu navegador no pudo inicializar WebGL para la vista 3D. Puedes usar la vista 2D vectorial.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f8fafc');

    // Environment map via RoomEnvironment + PMREMGenerator on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);

    // Balanced scientific lighting: warm key + cool fill + rim
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x64748b, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(6, 9, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 35;
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.65);
    rimLight.position.set(-7, -3, -6);
    scene.add(rimLight);

    // Build molecular geometry group
    const moleculeGroup = new THREE.Group();
    scene.add(moleculeGroup);

    const atomMeshes: Array<{ mesh: THREE.Mesh; atom: ChemicalAtom }> = [];
    const sphereSegments = isSoftwareGl ? 18 : 32;
    const cylSegments = isSoftwareGl ? 10 : 18;
    const unitSphereGeo = new THREE.SphereGeometry(1, sphereSegments, sphereSegments);
    const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, cylSegments, 1);

    const atomPosMap = new Map<number, THREE.Vector3>();
    const atomObjMap = new Map<number, ChemicalAtom>();

    for (const atom of molecule.atomos) {
      const pos = new THREE.Vector3(atom.x3d, atom.y3d, atom.z3d);
      atomPosMap.set(atom.id, pos);
      atomObjMap.set(atom.id, atom);
    }

    // Shared materials cache per element to reduce draw overhead
    const elementMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getElementMat = (symbol: string) => {
      const key = symbol;
      const cached = elementMatCache.get(key);
      if (cached) return cached;
      const meta = getElementMeta(symbol);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(meta.cpkColor),
        roughness: 0.26,
        metalness: 0.08,
      });
      elementMatCache.set(key, mat);
      return mat;
    };

    // Atoms
    for (const atom of molecule.atomos) {
      const meta = getElementMeta(atom.elemento);
      const pos = atomPosMap.get(atom.id)!;

      let radius = Math.max(0.24, Math.min(0.56, meta.covalentRadius * 0.48));
      if (styleMode === 'space-filling') {
        radius = Math.max(0.75, meta.vdwRadius * 0.78);
      } else if (styleMode === 'stick') {
        radius = 0.14;
      }

      const mesh = new THREE.Mesh(unitSphereGeo, getElementMat(meta.symbol));
      mesh.position.copy(pos);
      mesh.scale.setScalar(radius);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      moleculeGroup.add(mesh);
      atomMeshes.push({ mesh, atom });

      // Optional 3D element label sprite
      if (showLabels) {
        const labelTex = createSymbolSpriteTexture(meta.symbol, meta.textColor, meta.cpkColor);
        const spriteMat = new THREE.SpriteMaterial({
          map: labelTex,
          depthTest: false,
          transparent: true,
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.copy(pos).add(new THREE.Vector3(0, radius + 0.28, 0));
        sprite.scale.set(0.42, 0.42, 1);
        sprite.renderOrder = 2;
        moleculeGroup.add(sprite);
      }
    }

    const extraMaterials: THREE.Material[] = [];

    // Bonds (rendered in ball-and-stick and stick modes)
    if (styleMode !== 'space-filling') {
      const upVec = new THREE.Vector3(0, 1, 0);
      const ionicMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#6366f1'),
        roughness: 0.4,
        metalness: 0.1,
      });
      const aromaticMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#475569'),
        roughness: 0.35,
        metalness: 0.15,
      });
      extraMaterials.push(ionicMat, aromaticMat);

      const addCylinderSegment = (
        start: THREE.Vector3,
        end: THREE.Vector3,
        rad: number,
        mat: THREE.Material
      ) => {
        const dir = new THREE.Vector3().subVectors(end, start);
        const length = dir.length();
        if (length < 1e-4) return;
        const cyl = new THREE.Mesh(unitCylGeo, mat);
        cyl.position.copy(start).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
        cyl.scale.set(rad, length, rad);
        cyl.castShadow = !isSoftwareGl;
        moleculeGroup.add(cyl);
      };

      for (const bond of molecule.enlaces) {
        const p1 = atomPosMap.get(bond.origen);
        const p2 = atomPosMap.get(bond.destino);
        const a1 = atomObjMap.get(bond.origen);
        const a2 = atomObjMap.get(bond.destino);
        if (!p1 || !p2 || !a1 || !a2) continue;

        const dir = new THREE.Vector3().subVectors(p2, p1);
        const len = dir.length();
        if (len < 1e-4) continue;
        const unitDir = dir.clone().normalize();

        // Compute stable perpendicular vector
        const ref = Math.abs(unitDir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        const perp = new THREE.Vector3().crossVectors(unitDir, ref).normalize();

        const mat1 = getElementMat(getElementMeta(a1.elemento).symbol);
        const mat2 = getElementMat(getElementMeta(a2.elemento).symbol);
        const bondType = bond.tipo ?? 'covalente';

        if (bondType === 'ionico') {
          const segments = 5;
          for (let s = 0; s < segments; s++) {
            const t0 = (s + 0.18) / segments;
            const t1 = (s + 0.72) / segments;
            const segStart = new THREE.Vector3().lerpVectors(p1, p2, t0);
            const segEnd = new THREE.Vector3().lerpVectors(p1, p2, t1);
            addCylinderSegment(segStart, segEnd, 0.055, ionicMat);
          }
          continue;
        }

        const bondRadius = styleMode === 'stick' ? 0.11 : bond.orden === 1 ? 0.09 : 0.062;
        const offsets =
          bond.orden === 3
            ? [-0.14, 0, 0.14]
            : bond.orden === 2 || bondType === 'aromatico'
              ? [-0.095, 0.095]
              : [0];

        offsets.forEach((off, offIdx) => {
          const shift = perp.clone().multiplyScalar(off);
          const s1 = p1.clone().add(shift);
          const s2 = p2.clone().add(shift);
          const mid = new THREE.Vector3().lerpVectors(s1, s2, 0.5);

          if (bondType === 'aromatico' && offIdx === 1) {
            // Dashed secondary rod for delocalized aromatic bond
            for (let s = 0; s < 4; s++) {
              const t0 = (s + 0.15) / 4;
              const t1 = (s + 0.7) / 4;
              addCylinderSegment(
                new THREE.Vector3().lerpVectors(s1, s2, t0),
                new THREE.Vector3().lerpVectors(s1, s2, t1),
                0.052,
                aromaticMat
              );
            }
          } else {
            addCylinderSegment(s1, mid, bondRadius, mat1);
            addCylinderSegment(mid, s2, bondRadius, mat2);
          }
        });
      }
    }

    // Bounding sphere & ideal camera framing
    const box = new THREE.Box3().setFromObject(moleculeGroup);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const radius = Math.max(sphere.radius, 1.35);

    // Subtle soft contact shadow plane below molecule
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(radius * 3.4, radius * 3.4);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(sphere.center.x, box.min.y - 0.55, sphere.center.z);
    scene.add(shadowPlane);

    const idealDist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov * 0.5))) * 1.32;
    const defaultTarget = sphere.center.clone();
    const defaultPos = defaultTarget
      .clone()
      .add(new THREE.Vector3(idealDist * 0.45, idealDist * 0.28, idealDist * 0.85));

    camera.position.copy(defaultPos);
    camera.lookAt(defaultTarget);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = Math.max(1.4, radius * 0.8);
    controls.maxDistance = radius * 8;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.4;
    controls.update();

    // On-demand render scheduler with software WebGL fenceSync guard
    const gl = renderer.getContext() as WebGL2RenderingContext;
    let rafId: number | null = null;
    let dirty = true;
    let pendingSync: WebGLSync | null = null;
    let isResettingCamera = false;
    let lastClock = performance.now();
    let isDisposed = false;

    const afterDraw = () => {
      if (!isSoftwareGl || typeof gl.fenceSync !== 'function') return;
      if (pendingSync) gl.deleteSync(pendingSync);
      pendingSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    };

    const tick = (now: number) => {
      rafId = null;
      if (isDisposed) return;

      if (pendingSync && isSoftwareGl) {
        const status = gl.clientWaitSync(pendingSync, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) {
          rafId = requestAnimationFrame(tick);
          return;
        }
        gl.deleteSync(pendingSync);
        pendingSync = null;
      }

      const dt = Math.min((now - lastClock) / 1000, 0.05);
      lastClock = now;

      if (isResettingCamera) {
        const lambda = 7;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, defaultPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, defaultPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, defaultPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, defaultTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, defaultTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, defaultTarget.z, lambda, dt);
        if (
          camera.position.distanceTo(defaultPos) < 0.02 &&
          controls.target.distanceTo(defaultTarget) < 0.02
        ) {
          camera.position.copy(defaultPos);
          controls.target.copy(defaultTarget);
          isResettingCamera = false;
        }
        dirty = true;
      }

      const controlsMoved = controls.update();
      if (dirty || controlsMoved || controls.autoRotate || isResettingCamera) {
        dirty = false;
        renderer.render(scene, camera);
        afterDraw();
      }

      if (controls.autoRotate || isResettingCamera || (controls.enableDamping && controlsMoved)) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const requestRender = () => {
      if (isDisposed) return;
      dirty = true;
      if (rafId === null) {
        lastClock = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      isResettingCamera = false;
    });

    // ResizeObserver for crisp container fitting
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.floor(entry.contentRect.width));
        const h = Math.max(100, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    ro.observe(container);

    // Click raycast atom inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Ignore orbit drags
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        atomMeshes.map((entry) => entry.mesh),
        false
      );
      if (hits.length > 0) {
        const found = atomMeshes.find((entry) => entry.mesh === hits[0].object);
        setSelectedAtom(found ? found.atom : null);
      } else {
        setSelectedAtom(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Context lost/restored safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const onContextRestored = () => {
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    actionsRef.current = {
      resetCamera: () => {
        if (isSoftwareGl) {
          camera.position.copy(defaultPos);
          controls.target.copy(defaultTarget);
          controls.update();
          requestRender();
        } else {
          isResettingCamera = true;
          requestRender();
        }
      },
      capturePng: () => {
        const prevBg = scene.background;
        if (bgMode === 'transparent') {
          scene.background = null;
          shadowPlane.visible = false;
        } else {
          scene.background = new THREE.Color('#ffffff');
        }
        renderer.render(scene, camera);
        renderer.domElement.toBlob((blob) => {
          scene.background = prevBg;
          shadowPlane.visible = true;
          requestRender();
          if (!blob) {
            onNotify('error', 'Error al capturar 3D', 'No se pudo generar la imagen PNG.');
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(molecule.formula_molecular || 'molecula').replace(/[^a-zA-Z0-9]/g, '_')}_3D.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          onNotify('success', 'Captura 3D PNG descargada', 'Vista tridimensional exportada correctamente.');
        }, 'image/png');
      },
      setAutoRotate: (enabled: boolean) => {
        controls.autoRotate = !isSoftwareGl && enabled;
        requestRender();
      },
    };

    // Trigger initial render
    requestRender();

    return () => {
      isDisposed = true;
      actionsRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (pendingSync && typeof gl.deleteSync === 'function') {
        gl.deleteSync(pendingSync);
      }
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposeGroup(moleculeGroup);
      unitSphereGeo.dispose();
      unitCylGeo.dispose();
      elementMatCache.forEach((m) => m.dispose());
      extraMaterials.forEach((m) => m.dispose());
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [molecule, styleMode, showLabels, bgMode, onNotify]);

  if (webglError) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        {webglError}
      </div>
    );
  }

  const selectedMeta = selectedAtom ? getElementMeta(selectedAtom.elemento) : null;

  return (
    <div className="relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden h-[430px] select-none">
      {/* Dedicated WebGL mount target — no React children inside */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-left subtle interaction hint */}
      <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-white/95 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
        Arrastra para rotar · Rueda para zoom · Clic en un átomo
      </div>

      {/* Selected atom inspector (top-right, only appears when user clicks an atom) */}
      {selectedAtom && selectedMeta && (
        <div className="absolute top-3 right-3 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs text-slate-700 shadow-sm max-w-[230px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              {selectedMeta.name} ({selectedMeta.symbol})
            </span>
            <button
              type="button"
              onClick={() => setSelectedAtom(null)}
              className="text-slate-400 hover:text-slate-700 text-xs"
              aria-label="Cerrar inspector de átomo"
            >
              ×
            </button>
          </div>
          <div className="mt-1 space-y-0.5 text-[11px] text-slate-600 tabular-nums">
            {selectedMeta.atomicNumber > 0 && (
              <p>
                Z = {selectedMeta.atomicNumber} · Masa = {selectedMeta.atomicMass} u
              </p>
            )}
            <p>
              Coords (Å): ({selectedAtom.x3d.toFixed(2)}, {selectedAtom.y3d.toFixed(2)},{' '}
              {selectedAtom.z3d.toFixed(2)})
            </p>
            {(selectedAtom.pares_libres ?? 0) > 0 && (
              <p className="text-indigo-700">
                Pares libres: {selectedAtom.pares_libres}
              </p>
            )}
            {(selectedAtom.carga_formal ?? 0) !== 0 && (
              <p className="text-amber-700">
                Carga formal: {formatFormalCharge(selectedAtom.carga_formal)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Collapsible bottom control dock (solid surface, zero backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[calc(100%-24px)] flex flex-col items-center gap-1.5">
        {controlsOpen && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 shadow-sm">
            <div className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
              {(
                [
                  { id: 'ball-and-stick', label: 'Bolas y varillas' },
                  { id: 'space-filling', label: 'Espacio lleno' },
                  { id: 'stick', label: 'Varillas' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStyleMode(item.id)}
                  className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    styleMode === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowLabels((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                showLabels
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Mostrar u ocultar símbolos atómicos"
            >
              <Tag className="h-3 w-3" aria-hidden="true" />
              <span>Etiquetas</span>
            </button>

            {!isSoftwareGlMode && (
              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  autoRotate
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Rotar
              </button>
            )}

            <button
              type="button"
              onClick={() => actionsRef.current?.resetCamera()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Restablecer cámara"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Centrar</span>
            </button>

            <button
              type="button"
              onClick={() => actionsRef.current?.capturePng()}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              title="Exportar vista 3D como imagen PNG"
            >
              <Camera className="h-3 w-3" aria-hidden="true" />
              <span>3D PNG</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setControlsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 shadow-sm whitespace-nowrap shrink-0"
        >
          {controlsOpen ? (
            <>
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
              <span>Ocultar controles</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
              <span>Controles 3D</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
