import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { AudioAnalysisFrame, LuxuryStudioState } from '../types';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import { buildFullStudioScene, FullStudioSceneComponents } from '../scene/GreekStudioScene';
import { LightingManager } from '../scene/LightingManager';

interface StudioCanvasProps {
  studioState: LuxuryStudioState;
  onFpsUpdate?: (fps: number | null) => void;
  audioAnalyzer: AudioAnalyzer | null;
  audioPlaying: boolean;
  onAudioAnalysis: (analysis: AudioAnalysisFrame) => void;
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  studioState,
  onFpsUpdate,
  audioAnalyzer,
  audioPlaying,
  onAudioAnalysis,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const stateRef = useRef(studioState);
  stateRef.current = studioState;
  const audioAnalyzerRef = useRef(audioAnalyzer);
  audioAnalyzerRef.current = audioAnalyzer;
  const audioPlayingRef = useRef(audioPlaying);
  audioPlayingRef.current = audioPlaying;
  const onAudioAnalysisRef = useRef(onAudioAnalysis);
  onAudioAnalysisRef.current = onAudioAnalysis;

  const scheduleRenderRef = useRef<(() => void) | null>(null);
  const lightingManagerRef = useRef<LightingManager | null>(null);
  const cameraZoomRef = useRef<((zoomPercent: number) => void) | null>(null);

  useEffect(() => {
    stateRef.current = studioState;
    lightingManagerRef.current?.applyState(studioState);
    cameraZoomRef.current?.(studioState.cameraZoomPercent);
    scheduleRenderRef.current?.();
  }, [studioState]);

  useEffect(() => {
    if (audioPlaying) scheduleRenderRef.current?.();
  }, [audioPlaying]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8f9fb);
    const fog = new THREE.FogExp2(0xf8f9fb, 0.008);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      42,
      16 / 9,
      0.1,
      50
    );
    camera.position.set(0, 3.5, 11.2);
    const cameraTarget = new THREE.Vector3(0, 2.2, -0.5);
    const baseCameraOffset = camera.position.clone().sub(cameraTarget);
    camera.lookAt(cameraTarget);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    container.appendChild(renderer.domElement);

    let frameId = 0;
    let frameCount = 0;
    let lastFpsTime = performance.now();
    let lastFrameTime = lastFpsTime;
    let lastAudioUiUpdate = 0;
    const animationStartTime = lastFrameTime;
    const scheduleRender = () => {
      if (!frameId) {
        frameCount = 0;
        lastFpsTime = performance.now();
        lastFrameTime = lastFpsTime;
        frameId = requestAnimationFrame(animate);
      }
    };
    scheduleRenderRef.current = scheduleRender;

    let currentZoomPercent = 100;
    let cameraZoomAnimating = false;
    let cameraZoomStartTime = 0;
    const cameraZoomStartPosition = camera.position.clone();
    const cameraZoomTargetPosition = camera.position.clone();
    const updateCameraZoom = (zoomPercent: number) => {
      const safeZoomPercent = THREE.MathUtils.clamp(zoomPercent, 50, 150);
      if (safeZoomPercent === currentZoomPercent) return;

      currentZoomPercent = safeZoomPercent;
      cameraZoomStartPosition.copy(camera.position);
      cameraZoomTargetPosition
        .copy(cameraTarget)
        .addScaledVector(baseCameraOffset, 100 / safeZoomPercent);
      cameraZoomStartTime = performance.now();
      cameraZoomAnimating = true;
      scheduleRender();
    };
    cameraZoomRef.current = updateCameraZoom;

    const sceneComponents: FullStudioSceneComponents = buildFullStudioScene();
    scene.add(sceneComponents.root);

    const lightingManager = new LightingManager(
      scene,
      renderer,
      camera,
      fog,
      sceneComponents.lanternPointLight
    );
    lightingManagerRef.current = lightingManager;
    lightingManager.applyState(stateRef.current);

    function animate() {
      frameId = 0;
      const isHidden = document.hidden;
      const nowFrame = performance.now();
      const delta = Math.min((nowFrame - lastFrameTime) / 1000, 0.05);
      lastFrameTime = nowFrame;

      if (isHidden) {
        frameCount = 0;
        onFpsUpdate?.(null);
      } else {
        frameCount++;
        const now = performance.now();
        if (now - lastFpsTime >= 1000) {
          onFpsUpdate?.(Math.round((frameCount * 1000) / (now - lastFpsTime)));
          frameCount = 0;
          lastFpsTime = now;
        }
      }

      let keepAnimating = false;
      const currentState = stateRef.current;
      const isAudioPlaying = audioPlayingRef.current;
      const audioFrame = audioAnalyzerRef.current?.sample(nowFrame) ?? null;
      lightingManager.setAudioAnalysis(
        audioFrame,
        Boolean(currentState.audioSyncOn && isAudioPlaying),
        currentState.audioSensitivity,
        currentState.audioSmoothing,
        currentState.fadeDurationMs,
        nowFrame,
        currentState.audioProfile
      );
      if (audioFrame && nowFrame - lastAudioUiUpdate >= 100) {
        onAudioAnalysisRef.current({
          ...audioFrame,
          channelLevels: { ...lightingManager.getAudioChannelLevels() },
        });
        lastAudioUiUpdate = nowFrame;
      }

      if (cameraZoomAnimating) {
        const progress = THREE.MathUtils.clamp(
          (nowFrame - cameraZoomStartTime) / 400,
          0,
          1
        );
        const easedProgress = 1 - (1 - progress) ** 3;
        camera.position.lerpVectors(
          cameraZoomStartPosition,
          cameraZoomTargetPosition,
          easedProgress
        );
        camera.lookAt(cameraTarget);
        cameraZoomAnimating = progress < 1;
      }

      keepAnimating = lightingManager.update(
        delta,
        (nowFrame - animationStartTime) / 1000
      ) || cameraZoomAnimating || isAudioPlaying;

      renderer.render(scene, camera);
      if (keepAnimating && !isHidden) {
        frameId = requestAnimationFrame(animate);
      } else if (!keepAnimating) {
        frameCount = 0;
        onFpsUpdate?.(null);
      }
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleRender();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        frameCount = 0;
        onFpsUpdate?.(null);
      } else {
        lastFrameTime = performance.now();
        scheduleRender();
      }
    };

    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    scheduleRender();

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      scheduleRenderRef.current = null;
      lightingManagerRef.current = null;
      cameraZoomRef.current = null;
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      lightingManager.dispose();
      const geometries = new Set<THREE.BufferGeometry>();
      const materialResources = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) {
          const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          meshMaterials.forEach((material) => {
            materialResources.add(material);
            Object.values(material).forEach((value) => {
              if (value instanceof THREE.Texture) textures.add(value);
            });
          });
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materialResources.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full block select-none cursor-default" />;
};
