import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LuxuryStudioState, CameraPreset } from '../types';
import { buildOptimizedStudioScene, OptimizedSceneComponents } from '../scene/GreekStudioScene';
import { LightingManager } from '../scene/LightingManager';

interface StudioCanvasProps {
  studioState: LuxuryStudioState;
  activeCameraPreset: CameraPreset;
  onFpsUpdate?: (fps: number) => void;
}

const CAMERA_POSITIONS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [0, 2.8, 10.5], target: [0, 2.0, 0] },
  column: { pos: [-2.2, 2.4, 1.2], target: [-2.6, 2.2, -3.0] },
  mantel: { pos: [0, 2.0, 3.5], target: [0, 1.8, -2.8] },
  wide: { pos: [0, 3.8, 13.0], target: [0, 2.0, -1.0] },
};

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  studioState,
  activeCameraPreset,
  onFpsUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const stateRef = useRef(studioState);
  stateRef.current = studioState;

  const targetCamPos = useRef(new THREE.Vector3(...CAMERA_POSITIONS.hero.pos));
  const targetCamLook = useRef(new THREE.Vector3(...CAMERA_POSITIONS.hero.target));
  const isTransitioningCam = useRef(false);

  useEffect(() => {
    const config = CAMERA_POSITIONS[activeCameraPreset] || CAMERA_POSITIONS.hero;
    targetCamPos.current.set(...config.pos);
    targetCamLook.current.set(...config.target);
    isTransitioningCam.current = true;
  }, [activeCameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f9);

    const camera = new THREE.PerspectiveCamera(
      42,
      16 / 9,
      0.1,
      50
    );
    camera.position.set(...CAMERA_POSITIONS.hero.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // Optimized DPR for 60 FPS
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_POSITIONS.hero.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 3.0;
    controls.maxDistance = 18.0;
    controls.addEventListener('start', () => {
      isTransitioningCam.current = false;
    });

    const sceneComponents: OptimizedSceneComponents = buildOptimizedStudioScene();
    scene.add(sceneComponents.root);

    const lightingManager = new LightingManager(scene, renderer);

    let frameId = 0;
    let frameCount = 0;
    let lastFpsTime = performance.now();

    function animate() {
      frameId = requestAnimationFrame(animate);

      frameCount++;
      const now = performance.now();
      if (now - lastFpsTime >= 1000) {
        if (onFpsUpdate) {
          onFpsUpdate(Math.round((frameCount * 1000) / (now - lastFpsTime)));
        }
        frameCount = 0;
        lastFpsTime = now;
      }

      if (isTransitioningCam.current) {
        camera.position.lerp(targetCamPos.current, 0.08);
        controls.target.lerp(targetCamLook.current, 0.08);
        if (
          camera.position.distanceTo(targetCamPos.current) < 0.04 &&
          controls.target.distanceTo(targetCamLook.current) < 0.04
        ) {
          isTransitioningCam.current = false;
        }
      }

      controls.update();
      lightingManager.applyState(stateRef.current);

      renderer.render(scene, camera);
    }

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      lightingManager.dispose();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full block select-none cursor-grab active:cursor-grabbing" />;
};
