import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AudioAnalysisFrame, AudioLightId, AudioSyncProfile, LuxuryStudioState } from '../types';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import { buildFullStudioScene, FullStudioSceneComponents } from '../scene/GreekStudioScene';
import { LightingManager } from '../scene/LightingManager';
import { RED_COLOR_GRADE_MAX } from '../scene/redLightingLooks';
import {
  applyRedStudioRefProjection,
  buildRedLivestreamStudioScene,
  RedStudioSceneComponents,
} from '../scene/RedStudioScene';
import { RedLightingManager } from '../scene/RedLightingManager';

/**
 * Crimson film colour grade for Red Studio S-WORLD 001.
 * Runs after tone-mapping/output so it works on display sRGB values: mild S-curve
 * contrast, rich red/magenta saturation, warm crimson shadows and cream highlights.
 */
const RED_COLOR_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStrength: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 src = clamp(texel.rgb, 0.0, 1.0);
      vec3 c = src;

      // Filmic S-curve: deeper blacks and punchier highlights without clipping.
      vec3 sCurve = c * c * (3.0 - 2.0 * c);
      c = mix(c, sCurve, 0.42);

      // Push saturation so crimson walls, magenta petals and red wood pop.
      // Kept moderate so the rust-brown studio backdrop keeps its texture.
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      float saturation = mix(1.14, 1.04, smoothstep(0.55, 0.95, luma));
      c = mix(vec3(luma), c, saturation);

      // Selective red/magenta richness: strengthen warm dominant colours while
      // keeping magenta petals vivid (high red + high blue, low green).
      float redDom = clamp((c.r - max(c.g, c.b)) * 2.1, 0.0, 1.0);
      float magentaDom = clamp((min(c.r, c.b) - c.g) * 2.2, 0.0, 1.0);
      c.r = c.r * (1.0 + 0.08 * redDom);
      c.g = c.g * (1.0 - 0.05 * redDom);
      c.b = c.b * (1.0 + 0.03 * redDom);

      // Crimson split-tone: warm mid-tones toward electric red/orange, keep
      // magenta petals purple and protect bright skin/whites as warm cream.
      float tonedLuma = dot(c, vec3(0.299, 0.587, 0.114));
      float highMask = smoothstep(0.76, 1.0, tonedLuma);
      vec3 crimsonMid = vec3(
        c.r * 1.01 + 0.004,
        c.g * 0.87 + 0.003,
        c.b * mix(0.82, 1.05, magentaDom)
      );
      vec3 creamHigh = vec3(c.r * 1.005 + 0.001, c.g * 0.985 + 0.002, c.b * 0.95);
      c = mix(crimsonMid, creamHigh, highMask * 0.56);

      // Deep burgundy shadows with a hint of red, never flat grey.
      float shadowMask = (1.0 - smoothstep(0.0, 0.34, tonedLuma)) * (1.0 - magentaDom * 0.4);
      c += vec3(0.032, 0.002, 0.004) * shadowMask;
      c.r += 0.010 * highMask;
      c.b -= 0.010 * highMask;

      // Crush the lowest values slightly and deepen mids so blacks read glossy.
      c = max(c - 0.014, 0.0);
      c = pow(clamp(c, 0.0, 1.0), vec3(1.07));

      vec3 graded = mix(src, c, clamp(uStrength, 0.0, 1.0));
      gl_FragColor = vec4(graded, texel.a);
    }
  `,
};

interface StudioLightingController {
  applyState: (state: LuxuryStudioState) => void;
  setOnPeakDropComplete: (cb: (() => void) | null) => void;
  setPeakDropTriggerId: (triggerId: number) => void;
  setAudioAnalysis: (
    frame: AudioAnalysisFrame | null,
    enabled: boolean,
    sensitivity: number,
    smoothing: number,
    fadeDurationMs: number,
    nowMs: number,
    profile?: AudioSyncProfile
  ) => void;
  getAudioChannelLevels: () => Record<AudioLightId, number>;
  update: (deltaSeconds: number, elapsedSeconds: number) => boolean;
  getBloomPulse: () => number;
  dispose: () => void;
}

interface StudioCanvasProps {
  studioState: LuxuryStudioState;
  onFpsUpdate?: (fps: number | null) => void;
  audioAnalyzer: AudioAnalyzer | null;
  audioListening: boolean;
  onAudioAnalysis: (analysis: AudioAnalysisFrame) => void;
  peakDropTriggerId?: number;
  onPeakDropComplete?: () => void;
}

function currentRedGradeStrength(state: LuxuryStudioState): number {
  if (!state.redColorGrade) return 0;
  const value = state.redColorGradeStrength;
  return Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, RED_COLOR_GRADE_MAX) : 1;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  studioState,
  onFpsUpdate,
  audioAnalyzer,
  audioListening,
  onAudioAnalysis,
  peakDropTriggerId = 0,
  onPeakDropComplete,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const activeScene = studioState.activeScene;

  const stateRef = useRef(studioState);
  stateRef.current = studioState;
  const audioAnalyzerRef = useRef(audioAnalyzer);
  audioAnalyzerRef.current = audioAnalyzer;
  const audioListeningRef = useRef(audioListening);
  audioListeningRef.current = audioListening;
  const onAudioAnalysisRef = useRef(onAudioAnalysis);
  onAudioAnalysisRef.current = onAudioAnalysis;
  const onPeakDropCompleteRef = useRef(onPeakDropComplete);
  onPeakDropCompleteRef.current = onPeakDropComplete;

  const scheduleRenderRef = useRef<(() => void) | null>(null);
  const lightingManagerRef = useRef<StudioLightingController | null>(null);
  const cameraZoomRef = useRef<((zoomPercent: number) => void) | null>(null);

  useEffect(() => {
    stateRef.current = studioState;
    lightingManagerRef.current?.applyState(studioState);
    cameraZoomRef.current?.(studioState.cameraZoomPercent);
    scheduleRenderRef.current?.();
  }, [studioState]);

  useEffect(() => {
    if (peakDropTriggerId > 0) {
      lightingManagerRef.current?.setPeakDropTriggerId(peakDropTriggerId);
      scheduleRenderRef.current?.();
    }
  }, [peakDropTriggerId]);

  useEffect(() => {
    if (audioListening) scheduleRenderRef.current?.();
  }, [audioListening]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isRedStudio = activeScene === 'redLivestream';
    const isSoftwareGl = detectSoftwareWebGL();
    const initialWidth = Math.max(container.clientWidth, 320);
    const initialHeight = Math.max(container.clientHeight, 180);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isRedStudio ? 0x62030a : 0xf8f9fb);
    const fog = new THREE.FogExp2(isRedStudio ? 0x62030a : 0xf8f9fb, isRedStudio ? 0.03 : 0.008);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      isRedStudio ? 45 : 42,
      initialWidth / initialHeight,
      isRedStudio ? 0.05 : 0.1,
      isRedStudio ? 60 : 50
    );
    const cameraTarget = new THREE.Vector3(0, 2.2, -0.5);
    camera.position.set(0, 3.5, 11.2);
    const baseCameraOffset = camera.position.clone().sub(cameraTarget);
    if (isRedStudio) {
      applyRedStudioRefProjection(
        camera,
        initialWidth,
        initialHeight,
        stateRef.current.cameraZoomPercent
      );
    } else {
      camera.lookAt(cameraTarget);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(initialWidth, initialHeight);
    if (isRedStudio) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !isSoftwareGl && stateRef.current.shadowsEnabled;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    container.appendChild(renderer.domElement);

    // Procedural Studio IBL Environment Reflections (metal fixtures, gold stools, nails, mannequin stand)
    const roomEnvironment = new RoomEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.02;
    roomEnvironment.dispose();
    pmremGenerator.dispose();

    let lightingManager: StudioLightingController;
    if (isRedStudio) {
      const redComponents: RedStudioSceneComponents = buildRedLivestreamStudioScene({
        isSoftwareGl,
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      });
      scene.add(redComponents.root);
      lightingManager = new RedLightingManager(scene, renderer, fog, redComponents, isSoftwareGl);
    } else {
      const greekComponents: FullStudioSceneComponents = buildFullStudioScene({
        isSoftwareGl,
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      });
      scene.add(greekComponents.root);
      lightingManager = new LightingManager(
        scene,
        renderer,
        camera,
        fog,
        greekComponents.lanternPointLight
      );
    }

    lightingManagerRef.current = lightingManager;
    lightingManager.setOnPeakDropComplete(() => onPeakDropCompleteRef.current?.());
    lightingManager.applyState(stateRef.current);

    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let outputPass: OutputPass | null = null;
    let redColorGradePass: ShaderPass | null = null;

    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(initialWidth, initialHeight);

      renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(2, Math.round(initialWidth * 0.5)),
          Math.max(2, Math.round(initialHeight * 0.5))
        ),
        isRedStudio ? 0.035 : 0.045,
        isRedStudio ? 0.62 : 0.35,
        isRedStudio ? 2.15 : 2.25
      );
      outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
      if (isRedStudio) {
        redColorGradePass = new ShaderPass(RED_COLOR_GRADE_SHADER);
        redColorGradePass.uniforms.uStrength.value = currentRedGradeStrength(stateRef.current);
        composer.addPass(redColorGradePass);
      }
    }

    let frameId = 0;
    let pacingTimerId = 0;
    let disposed = false;
    let frameCount = 0;
    let lastFpsTime = performance.now();
    let lastFrameTime = lastFpsTime;
    let lastAudioUiUpdate = 0;
    const animationStartTime = lastFrameTime;

    const afterSoftwareDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            pacingTimerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            pacingTimerId = window.setTimeout(cb, 80);
          }
        };
        pacingTimerId = window.setTimeout(poll, 5);
      } else {
        pacingTimerId = window.setTimeout(cb, 80);
      }
    };

    const scheduleRender = () => {
      if (disposed) return;
      if (!frameId && !pacingTimerId) {
        frameCount = 0;
        lastFpsTime = performance.now();
        lastFrameTime = lastFpsTime;
        frameId = requestAnimationFrame(animate);
      }
    };
    scheduleRenderRef.current = scheduleRender;

    let currentZoomPercent = THREE.MathUtils.clamp(stateRef.current.cameraZoomPercent, 50, 150);
    let animatedZoomPercent = currentZoomPercent;
    let cameraZoomAnimating = false;
    let cameraZoomStartTime = 0;
    let cameraZoomStartValue = currentZoomPercent;
    const cameraZoomStartPosition = camera.position.clone();
    const cameraZoomTargetPosition = camera.position.clone();

    if (!isRedStudio) {
      camera.position
        .copy(cameraTarget)
        .addScaledVector(baseCameraOffset, 100 / currentZoomPercent);
      camera.lookAt(cameraTarget);
    }

    const updateCameraZoom = (zoomPercent: number) => {
      const safeZoomPercent = THREE.MathUtils.clamp(zoomPercent, 50, 150);
      if (safeZoomPercent === currentZoomPercent) return;

      currentZoomPercent = safeZoomPercent;
      cameraZoomStartTime = performance.now();
      cameraZoomAnimating = true;
      if (isRedStudio) {
        cameraZoomStartValue = animatedZoomPercent;
      } else {
        cameraZoomStartPosition.copy(camera.position);
        cameraZoomTargetPosition
          .copy(cameraTarget)
          .addScaledVector(baseCameraOffset, 100 / safeZoomPercent);
      }
      scheduleRender();
    };
    cameraZoomRef.current = updateCameraZoom;

    function animate() {
      frameId = 0;
      pacingTimerId = 0;
      if (disposed) return;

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
      const isAudioListening = audioListeningRef.current;
      // Read the latest frame produced by the analyzer's independent pump.
      // This does not run DSP, so rendering/visibility cannot stall analysis
      // and can never process the same audio twice.
      const audioFrame = audioAnalyzerRef.current?.sample(nowFrame) ?? null;
      lightingManager.setAudioAnalysis(
        audioFrame,
        Boolean(currentState.audioSyncOn && isAudioListening),
        currentState.audioSensitivity,
        currentState.audioSmoothing,
        currentState.fadeDurationMs,
        nowFrame,
        currentState.audioProfile
      );
      if (audioFrame && isAudioListening && nowFrame - lastAudioUiUpdate >= 100) {
        onAudioAnalysisRef.current({
          ...audioFrame,
          channelLevels: { ...lightingManager.getAudioChannelLevels() },
        });
        lastAudioUiUpdate = nowFrame;
      }

      if (cameraZoomAnimating) {
        const progress = THREE.MathUtils.clamp((nowFrame - cameraZoomStartTime) / 400, 0, 1);
        const easedProgress = 1 - (1 - progress) ** 3;
        if (isRedStudio && container) {
          animatedZoomPercent = THREE.MathUtils.lerp(
            cameraZoomStartValue,
            currentZoomPercent,
            easedProgress
          );
          applyRedStudioRefProjection(
            camera,
            Math.max(container.clientWidth, 1),
            Math.max(container.clientHeight, 1),
            animatedZoomPercent
          );
        } else {
          camera.position.lerpVectors(
            cameraZoomStartPosition,
            cameraZoomTargetPosition,
            easedProgress
          );
          camera.lookAt(cameraTarget);
        }
        cameraZoomAnimating = progress < 1;
      }

      keepAnimating =
        lightingManager.update(delta, (nowFrame - animationStartTime) / 1000) ||
        cameraZoomAnimating ||
        isAudioListening;

      if (composer && bloomPass) {
        bloomPass.strength = isRedStudio
          ? 0.035 + lightingManager.getBloomPulse() * 0.05
          : 0.045 + lightingManager.getBloomPulse() * 0.085;
        if (redColorGradePass) {
          redColorGradePass.uniforms.uStrength.value = currentRedGradeStrength(currentState);
        }
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (keepAnimating && !isHidden) {
        if (isSoftwareGl) {
          afterSoftwareDraw(() => {
            if (!disposed && !document.hidden) {
              frameId = requestAnimationFrame(animate);
            }
          });
        } else {
          frameId = requestAnimationFrame(animate);
        }
      } else if (!keepAnimating) {
        frameCount = 0;
        onFpsUpdate?.(null);
      }
    }

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      if (isRedStudio) {
        applyRedStudioRefProjection(camera, w, h, animatedZoomPercent);
      } else {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      renderer.setSize(w, h);
      if (composer && bloomPass) {
        composer.setSize(w, h);
        bloomPass.resolution.set(
          Math.max(2, Math.round(w * 0.5)),
          Math.max(2, Math.round(h * 0.5))
        );
      }
      scheduleRender();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        if (pacingTimerId) clearTimeout(pacingTimerId);
        frameId = 0;
        pacingTimerId = 0;
        frameCount = 0;
        onFpsUpdate?.(null);
      } else {
        lastFrameTime = performance.now();
        scheduleRender();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      if (frameId) cancelAnimationFrame(frameId);
      if (pacingTimerId) clearTimeout(pacingTimerId);
      frameId = 0;
      pacingTimerId = 0;
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    scheduleRender();

    return () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      if (pacingTimerId) clearTimeout(pacingTimerId);
      resizeObserver.disconnect();
      scheduleRenderRef.current = null;
      lightingManagerRef.current = null;
      cameraZoomRef.current = null;
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      lightingManager.dispose();
      renderPass?.dispose();
      bloomPass?.dispose();
      outputPass?.dispose();
      redColorGradePass?.dispose();
      composer?.dispose();
      envRenderTarget.dispose();
      scene.environment = null;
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
  }, [activeScene]);

  return <div ref={mountRef} className="w-full h-full block select-none cursor-default" />;
};
