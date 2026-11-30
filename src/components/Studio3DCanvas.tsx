import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Hammer,
  Move,
  Plus,
  RotateCw,
  Scaling,
  Trash2,
  Undo2,
} from 'lucide-react';
import { BlockKind, SceneBlock } from '../types';

interface Studio3DCanvasProps {
  blocks: SceneBlock[];
  onChangeBlocks?: (next: SceneBlock[]) => void;
  readOnly?: boolean;
  initialPlayMode?: boolean;
  worldTitle?: string;
  onCrystalsChange?: (collected: number) => void;
}

const BLOCK_CATALOG: {
  kind: BlockKind;
  label: string;
  defaultColor: string;
  sx: number;
  sy: number;
  sz: number;
}[] = [
  { kind: 'platform', label: 'Platform', defaultColor: '#334155', sx: 4, sy: 1, sz: 4 },
  { kind: 'spawn', label: 'Doğuş Padi', defaultColor: '#3B82F6', sx: 3, sy: 0.4, sz: 3 },
  { kind: 'boost', label: 'Hızlandırıcı', defaultColor: '#10B981', sx: 2, sy: 0.3, sz: 2 },
  { kind: 'obstacle', label: 'Engel', defaultColor: '#EF4444', sx: 3.2, sy: 1, sz: 0.9 },
  { kind: 'ramp', label: 'Rampa', defaultColor: '#F59E0B', sx: 3.5, sy: 1.5, sz: 4 },
  { kind: 'crystal', label: 'Kristal', defaultColor: '#38BDF8', sx: 1.2, sy: 2, sz: 1.2 },
  { kind: 'tower', label: 'Kule', defaultColor: '#64748B', sx: 2.6, sy: 5.5, sz: 2.6 },
  { kind: 'tree', label: 'Ağaç', defaultColor: '#22C55E', sx: 1.5, sy: 3.6, sz: 1.5 },
];

const COLOR_SWATCHES = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#38BDF8',
  '#22C55E',
  '#475569',
  '#E2E8F0',
];

function createStudBaseplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#151C28';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#243044';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  for (let gx = 0; gx < 4; gx += 1) {
    for (let gz = 0; gz < 4; gz += 1) {
      const cx = gx * 64 + 32;
      const cy = gz * 64 + 32;
      ctx.fillStyle = '#1D2738';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2B3A52';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildBlockGroup(block: SceneBlock, isSelected: boolean): THREE.Group {
  const group = new THREE.Group();
  group.position.set(block.x, block.y, block.z);
  group.rotation.y = block.rotY;
  group.userData.blockId = block.id;

  const baseColor = new THREE.Color(block.color);
  const accentColor = baseColor.clone().offsetHSL(0, 0, 0.12);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: block.kind === 'crystal' ? 0.18 : 0.62,
    metalness: block.kind === 'tower' || block.kind === 'boost' ? 0.38 : 0.12,
    emissive: isSelected ? new THREE.Color('#1D4ED8') : new THREE.Color('#000000'),
    emissiveIntensity: isSelected ? 0.45 : 0,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.45,
  });

  if (block.kind === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, block.sy * 0.45, 8),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85, metalness: 0.05 }),
    );
    trunk.position.y = block.sy * 0.225;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    const tier1 = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 1.4, block.sy * 0.32, block.sz * 1.4),
      primaryMat,
    );
    tier1.position.y = block.sy * 0.55;
    tier1.castShadow = true;
    group.add(tier1);

    const tier2 = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 1.0, block.sy * 0.28, block.sz * 1.0),
      trimMat,
    );
    tier2.position.y = block.sy * 0.8;
    tier2.castShadow = true;
    group.add(tier2);
  } else if (block.kind === 'tower') {
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 1.12, block.sy * 0.15, block.sz * 1.12),
      trimMat,
    );
    plinth.position.y = block.sy * 0.075;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 0.88, block.sy * 0.72, block.sz * 0.88),
      primaryMat,
    );
    shaft.position.y = block.sy * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 1.06, block.sy * 0.14, block.sz * 1.06),
      trimMat,
    );
    crown.position.y = block.sy * 0.92;
    crown.castShadow = true;
    group.add(crown);

    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 0.35, 0.35, block.sz * 0.35),
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.7,
        roughness: 0.2,
      }),
    );
    beacon.position.y = block.sy * 1.04;
    group.add(beacon);
  } else if (block.kind === 'crystal') {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.45, 6),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.6 }),
    );
    pedestal.position.y = -block.sy * 0.35;
    pedestal.castShadow = true;
    group.add(pedestal);

    const gemMat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
      emissive: baseColor,
      emissiveIntensity: 0.28,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(block.sx * 0.68, 0), gemMat);
    gem.position.y = 0.2;
    gem.castShadow = true;
    gem.userData.spin = true;
    group.add(gem);
  } else if (block.kind === 'boost') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx, block.sy, block.sz),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.7 }),
    );
    frame.receiveShadow = true;
    group.add(frame);

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 0.78, block.sy * 0.5, block.sz * 0.78),
      new THREE.MeshStandardMaterial({
        color: '#10B981',
        emissive: '#10B981',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
    );
    core.position.y = block.sy * 0.38;
    group.add(core);
  } else if (block.kind === 'spawn') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(block.sx, block.sy, block.sz), primaryMat);
    pad.receiveShadow = true;
    pad.castShadow = true;
    group.add(pad);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Math.min(block.sx, block.sz) * 0.32, 0.08, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.25, metalness: 0.8 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = block.sy * 0.52;
    group.add(ring);
  } else if (block.kind === 'ramp') {
    const rampShape = new THREE.Shape();
    rampShape.moveTo(-block.sz / 2, -block.sy / 2);
    rampShape.lineTo(block.sz / 2, -block.sy / 2);
    rampShape.lineTo(block.sz / 2, block.sy / 2);
    rampShape.closePath();
    const extrude = new THREE.ExtrudeGeometry(rampShape, {
      depth: block.sx,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    extrude.center();
    const rampMesh = new THREE.Mesh(extrude, primaryMat);
    rampMesh.rotation.y = Math.PI / 2;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(block.sx, block.sy, block.sz), primaryMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 0.92, 0.1, block.sz * 0.92),
      trimMat,
    );
    cap.position.y = block.sy / 2 + 0.05;
    cap.receiveShadow = true;
    group.add(cap);
  }

  group.traverse((child) => {
    child.userData.blockId = block.id;
  });

  return group;
}

function buildBloxAvatar(): {
  root: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#3B82F6', roughness: 0.45, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#FDBA74', roughness: 0.55, metalness: 0.05 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7, metalness: 0.1 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#38BDF8',
    emissive: '#0284C7',
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.85,
  });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.85, 0.4), legMat);
  leftLeg.position.set(-0.22, 0.425, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.85, 0.4), legMat);
  rightLeg.position.set(0.22, 0.425, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.48), bodyMat);
  torso.position.set(0, 1.325, 0);
  torso.castShadow = true;
  root.add(torso);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.85, 0.36), skinMat);
  leftArm.position.set(-0.66, 1.325, 0);
  leftArm.castShadow = true;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.85, 0.36), skinMat);
  rightArm.position.set(0.66, 1.325, 0);
  rightArm.castShadow = true;
  root.add(rightArm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), skinMat);
  head.position.set(0, 2.15, 0);
  head.castShadow = true;
  root.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.14), visorMat);
  visor.position.set(0, 2.2, -0.32);
  root.add(visor);

  return { root, leftArm, rightArm, leftLeg, rightLeg };
}

export const Studio3DCanvas: React.FC<Studio3DCanvasProps> = ({
  blocks,
  onChangeBlocks,
  readOnly = false,
  initialPlayMode = false,
  worldTitle,
  onCrystalsChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [playMode, setPlayMode] = useState(initialPlayMode);
  const [activeTool, setActiveTool] = useState<BlockKind>('platform');
  const [activeColor, setActiveColor] = useState('#3B82F6');
  const [gizmoMode, setGizmoMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [crystalsCollected, setCrystalsCollected] = useState(0);
  const [webglFallback, setWebglFallback] = useState(false);

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const activeColorRef = useRef(activeColor);
  activeColorRef.current = activeColor;
  const gizmoModeRef = useRef(gizmoMode);
  gizmoModeRef.current = gizmoMode;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const onChangeRef = useRef(onChangeBlocks);
  onChangeRef.current = onChangeBlocks;

  const rebuildSceneRef = useRef<() => void>(() => {});
  const resetAvatarRef = useRef<() => void>(() => {});
  const setCameraPresetRef = useRef<(preset: 'iso' | 'top' | 'front') => void>(() => {});
  const keysRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    setPlayMode(initialPlayMode);
  }, [initialPlayMode]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 800, mount.clientHeight || 520);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0D131F');
    scene.fog = new THREE.FogExp2('#0D131F', 0.014);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      52,
      (mount.clientWidth || 800) / (mount.clientHeight || 520),
      0.1,
      200,
    );
    camera.position.set(14, 12, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 4;
    controls.maxDistance = 48;
    controls.target.set(0, 1.5, 0);

    // Smooth camera preset transition state
    let cameraGoal: THREE.Vector3 | null = null;
    let targetGoal: THREE.Vector3 | null = null;
    controls.addEventListener('start', () => {
      cameraGoal = null;
      targetGoal = null;
    });

    setCameraPresetRef.current = (preset) => {
      if (preset === 'iso') {
        cameraGoal = new THREE.Vector3(14, 12, 18);
        targetGoal = new THREE.Vector3(0, 1.5, 0);
      } else if (preset === 'top') {
        cameraGoal = new THREE.Vector3(0, 26, 2);
        targetGoal = new THREE.Vector3(0, 0, 0);
      } else {
        cameraGoal = new THREE.Vector3(0, 6, 18);
        targetGoal = new THREE.Vector3(0, 2, 0);
      }
    };

    // TransformControls 3D Gizmo for selected blocks
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.75);
    const gizmoHelper = transformControls.getHelper();
    scene.add(gizmoHelper);

    let isGizmoDragging = false;
    transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value);
      isGizmoDragging = dragging;
      controls.enabled = !dragging;
      if (!dragging && transformControls.object && onChangeRef.current) {
        const obj = transformControls.object;
        const bId = obj.userData.blockId as string;
        const nextBlocks = blocksRef.current.map((b) => {
          if (b.id !== bId) return b;
          const sx = Number(Math.max(0.4, Math.min(16, b.sx * obj.scale.x)).toFixed(2));
          const sy = Number(Math.max(0.2, Math.min(16, b.sy * obj.scale.y)).toFixed(2));
          const sz = Number(Math.max(0.4, Math.min(16, b.sz * obj.scale.z)).toFixed(2));
          return {
            ...b,
            x: Number((Math.round(obj.position.x * 2) / 2).toFixed(2)),
            y: Number(Math.max(0, Math.round(obj.position.y * 2) / 2).toFixed(2)),
            z: Number((Math.round(obj.position.z * 2) / 2).toFixed(2)),
            rotY: Number(obj.rotation.y.toFixed(3)),
            sx,
            sy,
            sz,
          };
        });
        onChangeRef.current(nextBlocks);
      }
    });

    // Three-point warm/cool lighting
    scene.add(new THREE.HemisphereLight('#93C5FD', '#1E293B', 0.65));

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.45);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.55);
    rimLight.position.set(-14, 10, -16);
    scene.add(rimLight);

    // Baseplate
    const baseTex = createStudBaseplateTexture(renderer.capabilities.getMaxAnisotropy());
    const groundMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    groundMesh.name = 'baseplate';
    scene.add(groundMesh);

    // Drifting InstancedMesh sky clouds
    const cloudGeo = new THREE.BoxGeometry(3.2, 0.9, 2.0);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      roughness: 0.85,
      transparent: true,
      opacity: 0.65,
    });
    const cloudsMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, 24);
    cloudsMesh.frustumCulled = false;
    const cloudDummy = new THREE.Object3D();
    const cloudSeeds = Array.from({ length: 24 }, (_, i) => ({
      x: ((i * 21) % 72) - 36,
      y: 13 + (i % 4) * 2.1,
      z: ((i * 27) % 68) - 34,
      sx: 0.9 + (i % 3) * 0.45,
      speed: 0.3 + (i % 5) * 0.14,
    }));
    cloudSeeds.forEach((c, i) => {
      cloudDummy.position.set(c.x, c.y, c.z);
      cloudDummy.scale.set(c.sx, 1, c.sx * 0.85);
      cloudDummy.updateMatrix();
      cloudsMesh.setMatrixAt(i, cloudDummy.matrix);
    });
    cloudsMesh.instanceMatrix.needsUpdate = true;
    scene.add(cloudsMesh);

    const blocksGroup = new THREE.Group();
    scene.add(blocksGroup);

    const avatar = buildBloxAvatar();
    avatar.root.visible = playModeRef.current;
    scene.add(avatar.root);

    const avatarVelocity = new THREE.Vector3();
    let avatarGrounded = true;
    let walkPhase = 0;
    const collectedIds = new Set<string>();

    const placeAvatarAtSpawn = () => {
      const spawnBlock = blocksRef.current.find((b) => b.kind === 'spawn');
      if (spawnBlock) {
        avatar.root.position.set(spawnBlock.x, spawnBlock.y + spawnBlock.sy / 2 + 0.02, spawnBlock.z);
      } else {
        avatar.root.position.set(0, 0.02, 8);
      }
      avatarVelocity.set(0, 0, 0);
      avatarGrounded = true;
      collectedIds.clear();
      setCrystalsCollected(0);
    };
    resetAvatarRef.current = placeAvatarAtSpawn;
    placeAvatarAtSpawn();

    const rebuildBlocks = () => {
      transformControls.detach();
      while (blocksGroup.children.length > 0) {
        blocksGroup.remove(blocksGroup.children[0]);
      }
      let selectedGroup: THREE.Group | null = null;
      for (const b of blocksRef.current) {
        const isSel = b.id === selectedIdRef.current && !playModeRef.current && !readOnlyRef.current;
        const meshGroup = buildBlockGroup(b, isSel);
        blocksGroup.add(meshGroup);
        if (isSel) selectedGroup = meshGroup;
      }
      if (selectedGroup && !playModeRef.current && !readOnlyRef.current) {
        transformControls.setMode(gizmoModeRef.current);
        transformControls.attach(selectedGroup);
      }
    };
    rebuildSceneRef.current = rebuildBlocks;
    rebuildBlocks();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (playModeRef.current || readOnlyRef.current || isGizmoDragging) return;
      const dx = Math.abs(e.clientX - pointerDownPos.x);
      const dy = Math.abs(e.clientY - pointerDownPos.y);
      if (dx > 5 || dy > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const blockHits = raycaster.intersectObjects(blocksGroup.children, true);

      if (blockHits.length > 0 && !e.shiftKey) {
        const hitId = blockHits[0].object.userData.blockId as string | undefined;
        if (hitId) {
          setSelectedId(hitId);
          return;
        }
      }

      const groundHits = raycaster.intersectObject(groundMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const snappedX = Math.round(pt.x / 2) * 2;
        const snappedZ = Math.round(pt.z / 2) * 2;
        const preset =
          BLOCK_CATALOG.find((item) => item.kind === activeToolRef.current) || BLOCK_CATALOG[0];
        const newBlock: SceneBlock = {
          id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          kind: preset.kind,
          x: snappedX,
          y: preset.kind === 'tree' || preset.kind === 'tower' ? 0 : preset.sy / 2,
          z: snappedZ,
          sx: preset.sx,
          sy: preset.sy,
          sz: preset.sz,
          rotY: 0,
          color: activeColorRef.current || preset.defaultColor,
        };
        const nextBlocks = [...blocksRef.current, newBlock];
        onChangeRef.current?.(nextBlocks);
        setSelectedId(newBlock.id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      keysRef.current[e.code] = true;
      if (playModeRef.current && e.code === 'Space') {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 800;
      const h = mount.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const _moveDir = new THREE.Vector3();
    const _camTarget = new THREE.Vector3();
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);

      blocksGroup.traverse((obj) => {
        if (obj.userData.spin) {
          obj.rotation.y += dt * 1.4;
        }
      });

      // Drift sky clouds
      cloudSeeds.forEach((c, i) => {
        c.x += c.speed * dt;
        if (c.x > 38) c.x = -38;
        cloudDummy.position.set(c.x, c.y, c.z);
        cloudDummy.scale.set(c.sx, 1, c.sx * 0.85);
        cloudDummy.updateMatrix();
        cloudsMesh.setMatrixAt(i, cloudDummy.matrix);
      });
      cloudsMesh.instanceMatrix.needsUpdate = true;

      // Damped camera preset transitions
      if (cameraGoal && targetGoal) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoal.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoal.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoal.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetGoal.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetGoal.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetGoal.z, 6, dt);
        if (camera.position.distanceTo(cameraGoal) < 0.05) {
          cameraGoal = null;
          targetGoal = null;
        }
      }

      avatar.root.visible = playModeRef.current;

      if (playModeRef.current) {
        const keys = keysRef.current;
        const speed = 7.5;
        let moveX = 0;
        let moveZ = 0;
        if (keys['KeyW'] || keys['ArrowUp']) moveZ -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) moveZ += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;

        _moveDir.set(moveX, 0, moveZ);
        if (_moveDir.lengthSq() > 0) {
          _moveDir.normalize();
          avatar.root.position.x += _moveDir.x * speed * dt;
          avatar.root.position.z += _moveDir.z * speed * dt;
          avatar.root.rotation.y = Math.atan2(-_moveDir.x, -_moveDir.z);
          walkPhase += dt * 11;
          avatar.leftLeg.rotation.x = Math.sin(walkPhase) * 0.55;
          avatar.rightLeg.rotation.x = -Math.sin(walkPhase) * 0.55;
          avatar.leftArm.rotation.x = -Math.sin(walkPhase) * 0.45;
          avatar.rightArm.rotation.x = Math.sin(walkPhase) * 0.45;
        } else {
          avatar.leftLeg.rotation.x = THREE.MathUtils.damp(avatar.leftLeg.rotation.x, 0, 10, dt);
          avatar.rightLeg.rotation.x = THREE.MathUtils.damp(avatar.rightLeg.rotation.x, 0, 10, dt);
          avatar.leftArm.rotation.x = THREE.MathUtils.damp(avatar.leftArm.rotation.x, 0, 10, dt);
          avatar.rightArm.rotation.x = THREE.MathUtils.damp(avatar.rightArm.rotation.x, 0, 10, dt);
        }

        if ((keys['Space'] || keys['KeyJ']) && avatarGrounded) {
          avatarVelocity.y = 9.2;
          avatarGrounded = false;
        }

        avatarVelocity.y -= 22 * dt;
        avatar.root.position.y += avatarVelocity.y * dt;

        let floorY = 0;
        for (const b of blocksRef.current) {
          if (b.kind === 'crystal') {
            const dist = Math.hypot(avatar.root.position.x - b.x, avatar.root.position.z - b.z);
            if (dist < 1.5 && Math.abs(avatar.root.position.y - b.y) < 2.4 && !collectedIds.has(b.id)) {
              collectedIds.add(b.id);
              setCrystalsCollected(collectedIds.size);
            }
            continue;
          }
          const halfX = b.sx * 0.5 + 0.35;
          const halfZ = b.sz * 0.5 + 0.35;
          const topY = b.kind === 'tree' || b.kind === 'tower' ? b.y + b.sy : b.y + b.sy * 0.5;
          if (
            Math.abs(avatar.root.position.x - b.x) <= halfX &&
            Math.abs(avatar.root.position.z - b.z) <= halfZ &&
            avatar.root.position.y >= topY - 0.65 &&
            avatarVelocity.y <= 0
          ) {
            if (topY > floorY) floorY = topY;
            if (b.kind === 'boost' && avatar.root.position.y <= topY + 0.25) {
              avatarVelocity.y = 14.5;
              avatarGrounded = false;
            }
          }
        }

        if (avatar.root.position.y <= floorY) {
          avatar.root.position.y = floorY;
          if (avatarVelocity.y < 0) avatarVelocity.y = 0;
          avatarGrounded = true;
        }

        if (avatar.root.position.y < -10) {
          placeAvatarAtSpawn();
        }

        _camTarget.set(
          avatar.root.position.x,
          avatar.root.position.y + 1.8,
          avatar.root.position.z,
        );
        controls.target.lerp(_camTarget, 1 - Math.exp(-8 * dt));
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      transformControls.dispose();
      controls.dispose();
      baseTex.dispose();
      groundMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildSceneRef.current();
  }, [blocks, selectedId, playMode, gizmoMode]);

  useEffect(() => {
    onCrystalsChange?.(crystalsCollected);
  }, [crystalsCollected, onCrystalsChange]);

  const selectedBlock = blocks.find((b) => b.id === selectedId) || null;

  const updateSelectedBlock = (patch: Partial<SceneBlock>) => {
    if (!selectedId || !onChangeBlocks) return;
    onChangeBlocks(blocks.map((b) => (b.id === selectedId ? { ...b, ...patch } : b)));
  };

  const deleteSelectedBlock = () => {
    if (!selectedId || !onChangeBlocks) return;
    onChangeBlocks(blocks.filter((b) => b.id !== selectedId));
    setSelectedId(null);
  };

  const addBlockAtOrigin = () => {
    if (!onChangeBlocks) return;
    const preset = BLOCK_CATALOG.find((p) => p.kind === activeTool) || BLOCK_CATALOG[0];
    const offset = (blocks.length % 5) * 2 - 4;
    const next: SceneBlock = {
      id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      kind: preset.kind,
      x: offset,
      y: preset.kind === 'tree' || preset.kind === 'tower' ? 0 : preset.sy / 2 + 0.5,
      z: 0,
      sx: preset.sx,
      sy: preset.sy,
      sz: preset.sz,
      rotY: 0,
      color: activeColor,
    };
    onChangeBlocks([...blocks, next]);
    setSelectedId(next.id);
  };

  const togglePlayMode = () => {
    const next = !playMode;
    setPlayMode(next);
    if (next) {
      resetAvatarRef.current();
    }
  };

  const setVirtualKey = (code: string, active: boolean) => {
    keysRef.current[code] = active;
  };

  const totalCrystals = blocks.filter((b) => b.kind === 'crystal').length;

  return (
    <div className="relative w-full h-[540px] lg:h-[620px] rounded-xl overflow-hidden border border-slate-800 bg-[#0D131F] select-none">
      <div ref={mountRef} className="w-full h-full" />

      {webglFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0D131F] text-slate-300 p-6 text-center">
          <Gamepad2 className="w-10 h-10 text-blue-400 mb-3" />
          <p className="text-base font-semibold">3D WebGL Görünümü Kullanılamıyor</p>
          <p className="text-sm text-slate-400 mt-1 max-w-md">
            Tarayıcınızda donanım hızlandırma kapalı. Parça listesi üzerinden düzenlemeye devam edebilirsiniz.
          </p>
        </div>
      )}

      {/* Minimal Top HUD */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-[#0B0F17]/90 border border-slate-800 rounded-lg px-3 py-2 flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-100">{worldTitle || '3D Çalışma Alanı'}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-300">{blocks.length} parça</span>
          {playMode && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-sky-300">
                Kristal {crystalsCollected}/{totalCrystals}
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 bg-[#0B0F17]/90 border border-slate-800 rounded-lg p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setCameraPresetRef.current('iso')}
              className="px-2 py-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
            >
              İzometrik
            </button>
            <button
              type="button"
              onClick={() => setCameraPresetRef.current('top')}
              className="px-2 py-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
            >
              Üstten
            </button>
            <button
              type="button"
              onClick={() => setCameraPresetRef.current('front')}
              className="px-2 py-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded"
            >
              Ön
            </button>
          </div>

          {playMode && (
            <button
              type="button"
              onClick={() => resetAvatarRef.current()}
              className="px-3 py-2 text-xs font-medium bg-[#0B0F17]/90 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Yeniden Başla
            </button>
          )}
          <button
            type="button"
            onClick={togglePlayMode}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border ${
              playMode
                ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-500'
                : 'bg-blue-600 hover:bg-blue-500 text-white border-blue-500'
            }`}
          >
            {playMode ? (
              <>
                <Hammer className="w-3.5 h-3.5" />
                İnşa Moduna Dön
              </>
            ) : (
              <>
                <Gamepad2 className="w-3.5 h-3.5" />
                Test Et (Oyna)
              </>
            )}
          </button>
        </div>
      </div>

      {/* Playtest Bottom Controls (Keyboard hint + Interactive touch/mouse D-pad) */}
      {playMode && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#0B0F17]/92 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={() => setVirtualKey('KeyA', true)}
              onPointerUp={() => setVirtualKey('KeyA', false)}
              onPointerLeave={() => setVirtualKey('KeyA', false)}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 text-white"
              aria-label="Sola git"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualKey('KeyW', true)}
              onPointerUp={() => setVirtualKey('KeyW', false)}
              onPointerLeave={() => setVirtualKey('KeyW', false)}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 text-white"
              aria-label="İleri git"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualKey('KeyS', true)}
              onPointerUp={() => setVirtualKey('KeyS', false)}
              onPointerLeave={() => setVirtualKey('KeyS', false)}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 text-white"
              aria-label="Geri git"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualKey('KeyD', true)}
              onPointerUp={() => setVirtualKey('KeyD', false)}
              onPointerLeave={() => setVirtualKey('KeyD', false)}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 text-white"
              aria-label="Sağa git"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualKey('Space', true)}
              onPointerUp={() => setVirtualKey('Space', false)}
              onPointerLeave={() => setVirtualKey('Space', false)}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded font-semibold text-white ml-1"
            >
              Zıpla (Space)
            </button>
          </div>
          <span className="hidden md:inline text-slate-400">
            Klavye: <strong className="font-mono text-white">WASD</strong> +{' '}
            <strong className="font-mono text-white">Boşluk</strong> · Kamera: Sürükle
          </span>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock in Build Mode */}
      {!playMode && !readOnly && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(960px,96%)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="px-3 py-1 text-[11px] font-medium bg-[#0B0F17]/95 text-slate-300 hover:text-white border border-b-0 border-slate-700 rounded-t-lg inline-flex items-center gap-1 transition-colors"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Stüdyo Araçlarını Göster
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Görünümü Temizle
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full bg-[#0B0F17]/95 border border-slate-700 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-[#131926] p-1 rounded-lg border border-slate-800">
                  {BLOCK_CATALOG.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        setActiveTool(item.kind);
                        setActiveColor(item.defaultColor);
                      }}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        activeTool === item.kind
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={addBlockAtOrigin}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Sahneye Ekle
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Renk:</span>
                  <div className="flex items-center gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Renk ${hex}`}
                        onClick={() => {
                          setActiveColor(hex);
                          if (selectedBlock) {
                            updateSelectedBlock({ color: hex });
                          }
                        }}
                        style={{ backgroundColor: hex }}
                        className={`w-5 h-5 rounded-md border transition-transform ${
                          activeColor === hex ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {selectedBlock ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400 font-mono tabular-nums mr-1">
                      3D Gizmo:
                    </span>
                    <button
                      type="button"
                      onClick={() => setGizmoMode('translate')}
                      className={`px-2 py-1 rounded border inline-flex items-center gap-1 ${
                        gizmoMode === 'translate'
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      <Move className="w-3 h-3" />
                      Taşı
                    </button>
                    <button
                      type="button"
                      onClick={() => setGizmoMode('rotate')}
                      className={`px-2 py-1 rounded border inline-flex items-center gap-1 ${
                        gizmoMode === 'rotate'
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      Döndür
                    </button>
                    <button
                      type="button"
                      onClick={() => setGizmoMode('scale')}
                      className={`px-2 py-1 rounded border inline-flex items-center gap-1 ${
                        gizmoMode === 'scale'
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      <Scaling className="w-3 h-3" />
                      Ölçekle
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelectedBlock}
                      className="px-2 py-1 bg-rose-950/70 hover:bg-rose-900 text-rose-200 rounded border border-rose-800 inline-flex items-center gap-1 ml-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Sil
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-400">
                    Zemine tıklayıp blok ekleyin; mevcut bir bloğa tıklayarak 3D oklarla taşıyın, döndürün veya ölçekleyin.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
