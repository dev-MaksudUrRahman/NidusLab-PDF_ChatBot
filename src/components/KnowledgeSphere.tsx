import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SphereState } from '../types/chat';
import { KnowledgeSphereFallback } from './KnowledgeSphereFallback';

interface KnowledgeSphereProps {
  state: SphereState;
  compact?: boolean;
}

const STATE_TARGETS: Record<
  SphereState,
  { spinSpeed: number; ringSpeed: number; pulseAmp: number; coreIntensity: number; coreHex: number; ringHex: number }
> = {
  idle: { spinSpeed: 0.22, ringSpeed: 0.35, pulseAmp: 0.015, coreIntensity: 1.25, coreHex: 0xa3ff12, ringHex: 0x5bff9e },
  listening: { spinSpeed: 0.35, ringSpeed: 0.55, pulseAmp: 0.025, coreIntensity: 1.55, coreHex: 0xa3ff12, ringHex: 0xbef264 },
  searching: { spinSpeed: 0.65, ringSpeed: 1.1, pulseAmp: 0.055, coreIntensity: 1.95, coreHex: 0xb8ff3b, ringHex: 0x4ade80 },
  thinking: { spinSpeed: 0.85, ringSpeed: 1.35, pulseAmp: 0.045, coreIntensity: 2.15, coreHex: 0x5bff9e, ringHex: 0xa3ff12 },
  answering: { spinSpeed: 0.38, ringSpeed: 0.62, pulseAmp: 0.025, coreIntensity: 1.65, coreHex: 0xa3ff12, ringHex: 0x86efac },
  error: { spinSpeed: 0.12, ringSpeed: 0.18, pulseAmp: 0.008, coreIntensity: 0.75, coreHex: 0x94a3b8, ringHex: 0x64748b },
};

const _scratchMat4 = new THREE.Matrix4();
const _scratchVec3 = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchScale = new THREE.Vector3(1, 1, 1);
const _targetCoreColor = new THREE.Color();
const _targetRingColor = new THREE.Color();

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(163, 255, 18, 0.36)');
    grad.addColorStop(0.55, 'rgba(91, 255, 158, 0.16)');
    grad.addColorStop(1, 'rgba(6, 10, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMicroBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      const shade = 120 + Math.round(Math.sin(y * 0.25) * 14);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 128, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const KnowledgeSphere = memo(function KnowledgeSphere({ state, compact = false }: KnowledgeSphereProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SphereState>(state);
  stateRef.current = state;

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || reducedMotion) return;

    // Probe WebGL availability and software WebGL once
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!probeGl) {
      setWebglUnavailable(true);
      return;
    }
    const debugInfo = probeGl.getExtension('WEBGL_debug_renderer_info');
    const rendererString = String(
      debugInfo ? probeGl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : probeGl.getParameter(probeGl.RENDERER),
    );
    probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererString);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth || 220, 64);
    const height = Math.max(container.clientHeight || 220, 64);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(0, 0.25, 4.7);
    camera.lookAt(0, 0, 0);

    // 3-point warm/lime studio lighting
    const hemiLight = new THREE.HemisphereLight(0xd9ff8b, 0x052e16, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf7fee7, 1.6);
    keyLight.position.set(3.5, 4.5, 4.0);
    scene.add(keyLight);

    const limeRim = new THREE.PointLight(0xa3ff12, 3.3, 12, 1.6);
    limeRim.position.set(-2.6, 1.4, 2.0);
    scene.add(limeRim);

    const mintRim = new THREE.PointLight(0x5bff9e, 2.8, 12, 1.6);
    mintRim.position.set(2.4, -1.6, -1.8);
    scene.add(mintRim);

    // Composite 7-part Procedural Knowledge Sphere Group
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const bumpTex = createMicroBumpTexture();
    const shadowTex = createRadialShadowTexture();

    // Part 1: Inner glowing faceted core
    const coreGeo = new THREE.IcosahedronGeometry(0.56, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a2e05,
      emissive: 0xa3ff12,
      emissiveIntensity: 1.25,
      roughness: 0.32,
      metalness: 0.22,
      clearcoat: 0.85,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);

    // Part 2: Internal geometric wireframe lattice
    const latticeGeo = new THREE.IcosahedronGeometry(0.86, 1);
    const latticeMat = new THREE.MeshStandardMaterial({
      color: 0x5bff9e,
      emissive: 0x14532d,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.85,
      wireframe: true,
      transparent: true,
      opacity: 0.58,
    });
    const latticeMesh = new THREE.Mesh(latticeGeo, latticeMat);
    rootGroup.add(latticeMesh);

    // Part 3: Outer optical refractive glass shell
    const shellGeo = new THREE.SphereGeometry(1.06, 40, 32);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9f99d,
      emissive: 0x365314,
      emissiveIntensity: isSoftwareGl ? 0.12 : 0.04,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.52,
      thickness: 1.4,
      attenuationColor: new THREE.Color(0x84cc16),
      attenuationDistance: 2.2,
      transmission: isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: isSoftwareGl ? 0.14 : 0.92,
      depthWrite: false,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.renderOrder = 3;
    rootGroup.add(shellMesh);

    // Part 4: Equatorial brushed orbital ring
    const ringGeo1 = new THREE.TorusGeometry(1.42, 0.024, 14, 72);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      emissive: 0x3f6212,
      emissiveIntensity: 0.75,
      roughness: 0.24,
      metalness: 0.9,
      bumpMap: bumpTex,
      bumpScale: 0.006,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.14;
    rootGroup.add(ring1);

    // Part 5: Inclined secondary mint-green orbital ring
    const ringGeo2 = new THREE.TorusGeometry(1.56, 0.018, 12, 72);
    const ringMat2 = new THREE.MeshStandardMaterial({
      color: 0x5bff9e,
      emissive: 0x065f46,
      emissiveIntensity: 0.7,
      roughness: 0.38,
      metalness: 0.78,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI * 0.32;
    ring2.rotation.z = Math.PI * 0.25;
    rootGroup.add(ring2);

    // Part 6: Inner precision micro-ring
    const ringGeo3 = new THREE.TorusGeometry(1.22, 0.012, 10, 64);
    const ringMat3 = new THREE.MeshStandardMaterial({
      color: 0xa3ff12,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.8,
      roughness: 0.18,
      metalness: 0.95,
    });
    const ring3 = new THREE.Mesh(ringGeo3, ringMat3);
    ring3.rotation.y = Math.PI * 0.45;
    rootGroup.add(ring3);

    // Part 7: Instanced orbital knowledge nodes (24 nodes along ring 1 & 2)
    const nodeCount = 24;
    const nodeGeo = new THREE.OctahedronGeometry(0.036, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xf7fee7,
      emissive: 0xa3ff12,
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.8,
    });
    const orbitalNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    orbitalNodes.frustumCulled = false;
    rootGroup.add(orbitalNodes);

    // Subtle floating knowledge dust particles (low count, mobile-aware)
    const isMobile = window.innerWidth < 768;
    const particleCount = isMobile ? 28 : 56;
    const positions = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.65 + (i % 7) * 0.16;
      const theta = (i / particleCount) * Math.PI * 2;
      const phi = ((i * 1.618) % 1) * Math.PI - Math.PI / 2;
      positions[i * 3] = r * Math.cos(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * 0.85;
      positions[i * 3 + 2] = r * Math.cos(phi) * Math.sin(theta);
      phases[i] = i * 0.45;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xbef264,
      size: 0.04,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    rootGroup.add(particles);

    // Grounded soft radial contact glow disc
    const contactGeo = new THREE.CircleGeometry(1.5, 32);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const contactDisc = new THREE.Mesh(contactGeo, contactMat);
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.y = -1.42;
    scene.add(contactDisc);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Damped animation state
    let currentSpin = STATE_TARGETS.idle.spinSpeed;
    let currentRingSpeed = STATE_TARGETS.idle.ringSpeed;
    let currentPulseAmp = STATE_TARGETS.idle.pulseAmp;
    let currentIntensity = STATE_TARGETS.idle.coreIntensity;
    let elapsed = 0;
    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;

    const updateInstances = (time: number) => {
      for (let i = 0; i < nodeCount; i++) {
        const isFirstRing = i < 12;
        const idx = isFirstRing ? i : i - 12;
        const radius = isFirstRing ? 1.42 : 1.56;
        const angle = (idx / 12) * Math.PI * 2 + time * (isFirstRing ? 0.35 : -0.28);
        _scratchVec3.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
        _scratchVec3.applyEuler(isFirstRing ? ring1.rotation : ring2.rotation);
        _scratchQuat.setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          time + idx,
        );
        _scratchMat4.compose(_scratchVec3, _scratchQuat, _scratchScale);
        orbitalNodes.setMatrixAt(i, _scratchMat4);
      }
      orbitalNodes.instanceMatrix.needsUpdate = true;
    };

    const stepScene = (dt: number) => {
      elapsed += dt;
      const target = STATE_TARGETS[stateRef.current];
      const damp = 1 - Math.exp(-5.0 * dt);

      currentSpin = THREE.MathUtils.lerp(currentSpin, target.spinSpeed, damp);
      currentRingSpeed = THREE.MathUtils.lerp(currentRingSpeed, target.ringSpeed, damp);
      currentPulseAmp = THREE.MathUtils.lerp(currentPulseAmp, target.pulseAmp, damp);
      currentIntensity = THREE.MathUtils.lerp(currentIntensity, target.coreIntensity, damp);

      _targetCoreColor.setHex(target.coreHex);
      _targetRingColor.setHex(target.ringHex);
      coreMat.emissive.lerp(_targetCoreColor, damp);
      coreMat.emissiveIntensity = currentIntensity;
      ringMat1.color.lerp(_targetRingColor, damp);

      rootGroup.position.y = Math.sin(elapsed * 1.4) * 0.06;
      coreMesh.rotation.y += dt * currentSpin;
      coreMesh.rotation.x += dt * currentSpin * 0.45;
      latticeMesh.rotation.y -= dt * currentSpin * 0.7;
      latticeMesh.rotation.z += dt * currentSpin * 0.3;

      const scalePulse = 1 + Math.sin(elapsed * 3.1) * currentPulseAmp;
      coreMesh.scale.setScalar(scalePulse);

      ring1.rotation.z += dt * currentRingSpeed * 0.65;
      ring2.rotation.y -= dt * currentRingSpeed * 0.55;
      ring3.rotation.x += dt * currentRingSpeed * 0.85;
      particles.rotation.y += dt * currentSpin * 0.35;

      updateInstances(elapsed);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      stepScene(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    // Initial synchronous draw + start paced loop
    stepScene(0.016);
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 64);
      const h = Math.max(container.clientHeight, 64);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      coreGeo.dispose();
      coreMat.dispose();
      latticeGeo.dispose();
      latticeMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      ringGeo3.dispose();
      ringMat3.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      bumpTex.dispose();
      shadowTex.dispose();
      envTexture.dispose();
      renderer.dispose();
    };
  }, [reducedMotion]);

  if (webglUnavailable || reducedMotion) {
    return <KnowledgeSphereFallback state={state} compact={compact} />;
  }

  const sizeClass = compact ? 'w-14 h-14' : 'w-48 h-48 sm:w-56 sm:h-56';
  return (
    <div
      data-testid="knowledge-sphere"
      data-sphere-state={state}
      className={`relative ${sizeClass} mx-auto select-none`}
      aria-label="NidusLab Knowledge Sphere"
    >
      <div ref={mountRef} className="w-full h-full" />
    </div>
  );
});

export default KnowledgeSphere;
