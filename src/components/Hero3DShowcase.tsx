import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SceneBlock } from '../types';

interface Hero3DShowcaseProps {
  blocks: SceneBlock[];
  title: string;
}

function createBaseplateTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141C2B';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#243147';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  for (let gx = 0; gx < 4; gx += 1) {
    for (let gz = 0; gz < 4; gz += 1) {
      const cx = gx * 64 + 32;
      const cy = gz * 64 + 32;
      ctx.fillStyle = '#1D283B';
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildHeroBlock(block: SceneBlock): THREE.Group {
  const group = new THREE.Group();
  group.position.set(block.x, block.y, block.z);
  group.rotation.y = block.rotY;

  const col = new THREE.Color(block.color);
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: block.kind === 'crystal' ? 0.16 : 0.56,
    metalness: block.kind === 'tower' || block.kind === 'boost' ? 0.4 : 0.12,
  });

  if (block.kind === 'crystal') {
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.6 }),
    );
    ped.position.y = -block.sy * 0.35;
    group.add(ped);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(block.sx * 0.7, 0),
      new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.1,
        metalness: 0.2,
        clearcoat: 1,
        emissive: col,
        emissiveIntensity: 0.32,
      }),
    );
    gem.position.y = 0.25;
    gem.userData.spin = true;
    group.add(gem);
  } else if (block.kind === 'tower') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(block.sx * 1.1, block.sy * 0.15, block.sz * 1.1), mat);
    base.position.y = block.sy * 0.075;
    group.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(block.sx * 0.88, block.sy * 0.72, block.sz * 0.88), mat);
    body.position.y = block.sy * 0.5;
    group.add(body);
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(block.sx * 1.05, block.sy * 0.14, block.sz * 1.05),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.35, roughness: 0.25 }),
    );
    crown.position.y = block.sy * 0.92;
    group.add(crown);
  } else if (block.kind === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, block.sy * 0.45, 8),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85 }),
    );
    trunk.position.y = block.sy * 0.225;
    group.add(trunk);
    const crown1 = new THREE.Mesh(new THREE.BoxGeometry(block.sx * 1.4, block.sy * 0.32, block.sz * 1.4), mat);
    crown1.position.y = block.sy * 0.55;
    group.add(crown1);
    const crown2 = new THREE.Mesh(new THREE.BoxGeometry(block.sx, block.sy * 0.28, block.sz), mat);
    crown2.position.y = block.sy * 0.8;
    group.add(crown2);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(block.sx, block.sy, block.sz), mat);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
  }

  return group;
}

export const Hero3DShowcase: React.FC<Hero3DShowcaseProps> = ({ blocks, title }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;

  const rebuildRef = useRef<() => void>(() => {});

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
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 640, mount.clientHeight || 360);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0C121E');
    scene.fog = new THREE.FogExp2('#0C121E', 0.02);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (mount.clientWidth || 640) / (mount.clientHeight || 360),
      0.1,
      150,
    );
    camera.position.set(13, 10, 15);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.85;
    controls.enablePan = false;
    controls.minDistance = 8;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(0, 1.5, 0);

    scene.add(new THREE.HemisphereLight('#93C5FD', '#1E293B', 0.7));
    const sun = new THREE.DirectionalLight('#FFF7ED', 1.5);
    sun.position.set(14, 22, 12);
    sun.castShadow = !isSoftwareGl;
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#38BDF8', 0.6);
    rim.position.set(-12, 8, -12);
    scene.add(rim);

    const baseTex = createBaseplateTexture(renderer.capabilities.getMaxAnisotropy());
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.78, metalness: 0.08 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Instanced drifting sky clouds
    const cloudGeo = new THREE.BoxGeometry(2.8, 0.9, 1.8);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
    });
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, 22);
    clouds.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const cloudSeeds = Array.from({ length: 22 }, (_, i) => ({
      x: ((i * 19) % 56) - 28,
      y: 11 + (i % 4) * 1.8,
      z: ((i * 23) % 52) - 26,
      sx: 0.85 + (i % 3) * 0.4,
      speed: 0.35 + (i % 5) * 0.12,
    }));
    cloudSeeds.forEach((c, i) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.set(c.sx, 1, c.sx * 0.8);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
    scene.add(clouds);

    // Composite animated hero BloxAvatar standing on spawn/center
    const avatar = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#3B82F6', roughness: 0.4 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#FDBA74', roughness: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7 });
    const visorMat = new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.5, roughness: 0.15 });

    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.8, 0.38), legMat);
    lLeg.position.set(-0.21, 0.4, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.8, 0.38), legMat);
    rLeg.position.set(0.21, 0.4, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.9, 0.46), bodyMat);
    torso.position.set(0, 1.25, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.64, 0.64), skinMat);
    head.position.set(0, 2.05, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.14), visorMat);
    visor.position.set(0, 2.1, -0.3);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 0.34), skinMat);
    lArm.position.set(-0.62, 1.25, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 0.34), skinMat);
    rArm.position.set(0.62, 1.25, 0);
    avatar.add(lLeg, rLeg, torso, head, visor, lArm, rArm);
    scene.add(avatar);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const rebuildWorld = () => {
      while (worldGroup.children.length > 0) {
        worldGroup.remove(worldGroup.children[0]);
      }
      for (const b of blocksRef.current) {
        worldGroup.add(buildHeroBlock(b));
      }
      const spawn = blocksRef.current.find((b) => b.kind === 'spawn');
      if (spawn) {
        avatar.position.set(spawn.x, spawn.y + spawn.sy / 2 + 0.02, spawn.z);
      } else {
        avatar.position.set(0, 0.02, 5);
      }
    };
    rebuildRef.current = rebuildWorld;
    rebuildWorld();

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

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
      const elapsed = clock.getElapsedTime();

      worldGroup.traverse((obj) => {
        if (obj.userData.spin) obj.rotation.y += dt * 1.4;
      });

      // Gentle idle hover/wave on hero avatar
      rArm.rotation.x = Math.sin(elapsed * 2.4) * 0.25 - 0.15;
      lArm.rotation.x = -Math.sin(elapsed * 2.4) * 0.15;
      head.rotation.y = Math.sin(elapsed * 1.1) * 0.25;

      // Drift sky clouds
      cloudSeeds.forEach((c, i) => {
        c.x += c.speed * dt;
        if (c.x > 30) c.x = -30;
        dummy.position.set(c.x, c.y, c.z);
        dummy.scale.set(c.sx, 1, c.sx * 0.8);
        dummy.updateMatrix();
        clouds.setMatrixAt(i, dummy.matrix);
      });
      clouds.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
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
      controls.dispose();
      baseTex.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildRef.current();
  }, [blocks]);

  return (
    <div className="relative w-full h-full min-h-[320px] lg:min-h-[380px] bg-[#0C121E]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 bg-[#0B0F17]/90 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 pointer-events-none">
        Canlı 3D Önizleme · <span className="text-white font-medium">{title}</span> · Sürükleyerek Döndürün
      </div>
    </div>
  );
};
