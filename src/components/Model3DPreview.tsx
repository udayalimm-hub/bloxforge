import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface Model3DPreviewProps {
  mode: 'avatar' | 'asset';
  primaryColor?: string;
  accentColor?: string;
  assetType?: 'mesh' | 'texture' | 'audio' | 'prefab';
  label?: string;
}

export const Model3DPreview: React.FC<Model3DPreviewProps> = ({
  mode,
  primaryColor = '#3B82F6',
  accentColor = '#38BDF8',
  assetType = 'mesh',
  label,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ mode, primaryColor, accentColor, assetType });
  propsRef.current = { mode, primaryColor, accentColor, assetType };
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
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth || 320, mount.clientHeight || 240);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B101A');

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (mount.clientWidth || 320) / (mount.clientHeight || 240),
      0.1,
      50,
    );
    camera.position.set(2.8, 2.2, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.4;
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 8;
    controls.target.set(0, 1.0, 0);

    scene.add(new THREE.HemisphereLight('#93C5FD', '#1E293B', 0.75));
    const key = new THREE.DirectionalLight('#FFF7ED', 1.4);
    key.position.set(4, 6, 4);
    scene.add(key);

    const stageRing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.5, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.65 }),
    );
    stageRing.position.y = -0.07;
    scene.add(stageRing);

    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);

    const rebuild = () => {
      while (subjectGroup.children.length > 0) {
        subjectGroup.remove(subjectGroup.children[0]);
      }
      const { mode: m, primaryColor: pCol, accentColor: aCol, assetType: aType } = propsRef.current;

      if (m === 'avatar') {
        const torsoMat = new THREE.MeshStandardMaterial({ color: pCol, roughness: 0.45, metalness: 0.1 });
        const skinMat = new THREE.MeshStandardMaterial({ color: '#FDBA74', roughness: 0.55 });
        const legMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.7 });
        const visorMat = new THREE.MeshStandardMaterial({
          color: aCol,
          emissive: aCol,
          emissiveIntensity: 0.35,
          roughness: 0.15,
          metalness: 0.8,
        });

        const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.78, 0.36), legMat);
        lLeg.position.set(-0.2, 0.39, 0);
        const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.78, 0.36), legMat);
        rLeg.position.set(0.2, 0.39, 0);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.88, 0.44), torsoMat);
        torso.position.set(0, 1.22, 0);
        const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.32), skinMat);
        lArm.position.set(-0.6, 1.22, 0);
        const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.78, 0.32), skinMat);
        rArm.position.set(0.6, 1.22, 0);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), skinMat);
        head.position.set(0, 1.98, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.14), visorMat);
        visor.position.set(0, 2.02, 0.29);

        subjectGroup.add(lLeg, rLeg, torso, lArm, rArm, head, visor);
      } else if (aType === 'texture') {
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.75, 24, 24),
          new THREE.MeshPhysicalMaterial({
            color: pCol,
            roughness: 0.2,
            metalness: 0.55,
            clearcoat: 1,
          }),
        );
        sphere.position.y = 1.05;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.98, 0.06, 12, 32),
          new THREE.MeshStandardMaterial({ color: aCol, roughness: 0.3, metalness: 0.8 }),
        );
        ring.position.y = 1.05;
        ring.rotation.x = Math.PI / 3;
        subjectGroup.add(sphere, ring);
      } else if (aType === 'audio') {
        const cols = [-0.55, -0.18, 0.18, 0.55];
        const heights = [0.65, 1.25, 1.55, 0.9];
        cols.forEach((cx, idx) => {
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, heights[idx], 0.24),
            new THREE.MeshStandardMaterial({
              color: idx % 2 === 0 ? pCol : aCol,
              roughness: 0.3,
              metalness: 0.4,
            }),
          );
          bar.position.set(cx, heights[idx] / 2 + 0.15, 0);
          subjectGroup.add(bar);
        });
      } else {
        // Composite 3D prefab / mesh crystal tower
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.35, 1.1),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.5 }),
        );
        plinth.position.y = 0.18;
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.62, 0),
          new THREE.MeshPhysicalMaterial({
            color: pCol,
            roughness: 0.12,
            metalness: 0.25,
            clearcoat: 1,
          }),
        );
        core.position.y = 1.1;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.82, 0.05, 8, 24),
          new THREE.MeshStandardMaterial({ color: aCol, emissive: aCol, emissiveIntensity: 0.4 }),
        );
        halo.position.y = 1.1;
        halo.rotation.x = Math.PI / 2.4;
        subjectGroup.add(plinth, core, halo);
      }
    };

    rebuildRef.current = rebuild;
    rebuild();

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 320;
      const h = mount.clientHeight || 240;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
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
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildRef.current();
  }, [mode, primaryColor, accentColor, assetType]);

  return (
    <div className="relative w-full h-56 rounded-xl overflow-hidden border border-slate-800 bg-[#0B101A]">
      <div ref={mountRef} className="w-full h-full" />
      {label && (
        <div className="absolute bottom-2 left-2.5 text-[11px] text-slate-300 bg-[#0B0F17]/90 border border-slate-800 rounded px-2 py-0.5 pointer-events-none">
          {label}
        </div>
      )}
    </div>
  );
};
