"use client";

import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Clock,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LoopSubdivision } from "three-subdivide";

import lookupJson from "@/data/fsaverage5-vertex-lookup.json";
import type { FrameEvent } from "@/lib/schemas";
import type { AnalysisPhase } from "@/lib/store";

type BrainSceneProps = {
  phase: AnalysisPhase;
  frame: FrameEvent | null;
  isOpen: boolean;
  onToggleOpen?: () => void;
  onProgress?: (progress: number) => void;
  onReady?: () => void;
};

type HemisphereId = "left" | "right";

type VertexLookupAsset = {
  verticesPerHemisphere: number;
  pointsPerHemisphere: number;
  regionCounts: number[];
  left: {
    vertexToSample: number[];
  };
  right: {
    vertexToSample: number[];
  };
};

type HemisphereRuntime = {
  group: Group;
  basePosition: Vector3;
  surfaceCentroid: Vector3;
  surfaceArea: number;
  outlineMesh: Mesh;
  shellMesh: Mesh;
  shellColorAttribute: BufferAttribute;
  shellColors: Float32Array;
  vertexToSamples: Uint16Array;
  vertexRegions: Uint8Array;
  vertexCount: number;
};

const vertexLookup = lookupJson as VertexLookupAsset;

const MODEL_URLS = {
  left: "/tribev2-assets/brain-left-hemisphere-1b9f386f.glb",
  right: "/tribev2-assets/brain-right-hemisphere-f0dea562.glb",
  leftInflated: "/tribev2-assets/brain-left-hemisphere-inflated-23f77205.glb",
  rightInflated: "/tribev2-assets/brain-right-hemisphere-inflated-1ded8aca.glb",
} as const;

const SUBDIVISION_PARAMS = {
  split: false,
  preserveEdges: true,
  uvSmooth: false,
} as const;
const SHELL_SUBDIVISIONS = 1;

const SAMPLE_REGION_LOOKUP = buildSampleRegionLookup(
  vertexLookup.pointsPerHemisphere,
  vertexLookup.regionCounts,
);

const LEFT_VERTEX_TO_SAMPLE = Uint16Array.from(vertexLookup.left.vertexToSample);
const RIGHT_VERTEX_TO_SAMPLE = Uint16Array.from(vertexLookup.right.vertexToSample);

const NEUTRAL = new Color("#f3f5f8");
const PALE = new Color("#fffce9");
const YELLOW = new Color("#fff45d");
const ORANGE = new Color("#ff9529");
const RED = new Color("#ff4d16");
const ORBIT_RADIUS = 6.35;

export default function BrainScene({
  phase,
  frame,
  isOpen,
  onToggleOpen,
  onProgress,
  onReady,
}: BrainSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  const frameRef = useRef(frame);
  const openRef = useRef(isOpen);
  const toggleOpenRef = useRef(onToggleOpen);
  const progressRef = useRef(onProgress);
  const readyRef = useRef(onReady);

  useEffect(() => {
    phaseRef.current = phase;
    frameRef.current = frame;
    openRef.current = isOpen;
    toggleOpenRef.current = onToggleOpen;
    progressRef.current = onProgress;
    readyRef.current = onReady;
  }, [phase, frame, isOpen, onToggleOpen, onProgress, onReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setClearColor(0xffffff, 0);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(
      25,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100,
    );
    camera.position.set(0, 0, ORBIT_RADIUS);
    camera.lookAt(0, 0, 0);
    camera.up.set(0, 1, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.rotateSpeed = 1;
    controls.minDistance = ORBIT_RADIUS;
    controls.maxDistance = ORBIT_RADIUS;
    controls.minPolarAngle = 0.001;
    controls.maxPolarAngle = Math.PI - 0.001;
    controls.target.set(0, 0, 0);

    scene.add(new AmbientLight(0xffffff, 0.56));
    scene.add(new HemisphereLight(0xfafcff, 0xd9e4ee, 0.44));

    const keyLight = new DirectionalLight(0xffffff, 1.54);
    keyLight.position.set(2.7, 3.1, 5.6);
    scene.add(keyLight);

    const fillLight = new DirectionalLight(0xd6dfeb, 0.88);
    fillLight.position.set(-3.3, 1.6, 3.7);
    scene.add(fillLight);

    const rimLight = new DirectionalLight(0xe7edf5, 1.05);
    rimLight.position.set(-1.9, -0.9, -3.6);
    scene.add(rimLight);

    const topLight = new DirectionalLight(0xffffff, 0.58);
    topLight.position.set(0, 4.4, 2.4);
    scene.add(topLight);

    const root = new Group();
    root.scale.setScalar(0.01);
    root.position.set(0, -0.02, 0);

    const presentationGroup = new Group();
    presentationGroup.rotation.x = presentationRotationXFor(phaseRef.current, openRef.current);
    presentationGroup.rotation.y = presentationRotationYFor();
    root.add(presentationGroup);
    scene.add(root);

    const scratchColor = new Color();
    let assetProgress = 0;
    let processingProgress = 0;
    let hasReportedReady = false;
    const reportReady = () => {
      if (hasReportedReady) {
        return;
      }
      hasReportedReady = true;
      progressRef.current?.(1);
      readyRef.current?.();
    };
    const reportProgress = () => {
      const combined = assetProgress * 0.55 + processingProgress * 0.45;
      progressRef.current?.(MathUtils.clamp(combined, 0, 0.995));
    };
    progressRef.current?.(0.01);
    const loader = new GLTFLoader();
    const runtime = {
      left: null as HemisphereRuntime | null,
      right: null as HemisphereRuntime | null,
      fitScale: 1,
    };

    let rafId = 0;
    let disposed = false;
    const clock = new Clock();
    const orbitCenterLocal = new Vector3();
    const orbitTarget = new Vector3();
    const size = new Vector3();
    const drag = {
      active: false,
      dragged: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
    };

    let hasInteracted = false;

    const onResize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      const viewportWidth = getSceneViewportWidth(width, phaseRef.current);
      camera.aspect = viewportWidth / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      renderer.setViewport(0, 0, viewportWidth, height);
      renderer.setScissor(0, 0, viewportWidth, height);
      renderer.setScissorTest(viewportWidth < width);
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const domElement = renderer.domElement;
    domElement.style.pointerEvents = "auto";
    domElement.style.cursor = "grab";

    const beginDrag = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }

      drag.active = true;
      drag.dragged = false;
      drag.pointerId = event.pointerId;
      drag.startX = event.clientX;
      drag.startY = event.clientY;

      domElement.style.cursor = "grabbing";
    };

    const updateDrag = (event: PointerEvent) => {
      if (!drag.active || event.pointerId !== drag.pointerId) {
        return;
      }

      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;

      if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
        drag.dragged = true;
        hasInteracted = true;
      }
    };

    const endDrag = (event: PointerEvent) => {
      if (!drag.active || event.pointerId !== drag.pointerId) {
        return;
      }

      const shouldToggle = !drag.dragged;

      drag.active = false;
      drag.pointerId = -1;
      domElement.style.cursor = "grab";

      if (shouldToggle) {
        toggleOpenRef.current?.();
      }
    };

    domElement.addEventListener("pointerdown", beginDrag);
    domElement.addEventListener("pointermove", updateDrag);
    domElement.addEventListener("pointerup", endDrag);
    domElement.addEventListener("pointercancel", endDrag);

    const loadStates = new Map<string, { loaded: number; total: number; complete: boolean }>(
      Object.values(MODEL_URLS).map((url) => [url, { loaded: 0, total: 0, complete: false }]),
    );
    const updateAssetProgress = () => {
      let knownLoaded = 0;
      let knownTotal = 0;
      let completeUnknown = 0;
      let totalUnknown = 0;

      for (const state of loadStates.values()) {
        if (state.total > 0) {
          knownLoaded += Math.min(state.loaded, state.total);
          knownTotal += state.total;
        } else {
          totalUnknown += 1;
          if (state.complete) {
            completeUnknown += 1;
          }
        }
      }

      const byteProgress = knownTotal > 0 ? knownLoaded / knownTotal : 0;
      const fallbackProgress =
        totalUnknown > 0 ? completeUnknown / totalUnknown : 0;
      assetProgress = Math.max(byteProgress, fallbackProgress);
      reportProgress();
    };

    const loadGltfWithProgress = (url: string) =>
      new Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>>((resolve, reject) => {
        loader.load(
          url,
          (gltf) => {
            const state = loadStates.get(url);
            if (state) {
              state.complete = true;
              if (state.total > 0) {
                state.loaded = state.total;
              }
            }
            updateAssetProgress();
            resolve(gltf);
          },
          (event) => {
            const state = loadStates.get(url);
            if (!state) {
              return;
            }

            state.loaded = event.loaded;
            if (event.total > 0) {
              state.total = event.total;
            }
            updateAssetProgress();
          },
          (error) => reject(error),
        );
      });

    Promise.all([
      loadGltfWithProgress(MODEL_URLS.left),
      loadGltfWithProgress(MODEL_URLS.right),
      loadGltfWithProgress(MODEL_URLS.leftInflated),
      loadGltfWithProgress(MODEL_URLS.rightInflated),
    ])
      .then(async ([leftPial, rightPial, leftInflated, rightInflated]) => {
        if (disposed) {
          return;
        }

        runtime.left = await createHemisphereRuntime(
          "left",
          leftPial.scene,
          leftInflated.scene,
          LEFT_VERTEX_TO_SAMPLE,
          (localProgress) => {
            processingProgress = localProgress * 0.48;
            reportProgress();
          },
        );
        runtime.right = await createHemisphereRuntime(
          "right",
          rightPial.scene,
          rightInflated.scene,
          RIGHT_VERTEX_TO_SAMPLE,
          (localProgress) => {
            processingProgress = 0.48 + localProgress * 0.48;
            reportProgress();
          },
        );
        processingProgress = 0.98;
        reportProgress();

        presentationGroup.add(runtime.left.group);
        presentationGroup.add(runtime.right.group);

        presentationGroup.updateMatrixWorld(true);
        const fitBounds = new Box3();
        fitBounds.expandByObject(runtime.left.group);
        fitBounds.expandByObject(runtime.right.group);
        fitBounds.getSize(size);
        orbitCenterLocal
          .copy(runtime.left.surfaceCentroid)
          .multiplyScalar(runtime.left.surfaceArea)
          .addScaledVector(runtime.right.surfaceCentroid, runtime.right.surfaceArea)
          .multiplyScalar(1 / Math.max(runtime.left.surfaceArea + runtime.right.surfaceArea, 1));
        runtime.fitScale = 0.9 / Math.max(size.x, size.y, 1);
        root.scale.setScalar(runtime.fitScale * phaseScaleFor(phaseRef.current, openRef.current));
        root.position.x = phaseOffsetFor(phaseRef.current);
        processingProgress = 1;
        reportProgress();
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            reportReady();
          });
        });
      })
      .catch((error) => {
        console.error("Failed to load TRIBE v2 brain assets.", error);
      });

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();
      const currentPhase = phaseRef.current;
      const currentFrame = frameRef.current;
      const open = openRef.current;
      const phaseScale = phaseScaleFor(currentPhase, open);
      const targetX = phaseOffsetFor(currentPhase);
      const presentationRotationX = presentationRotationXFor(currentPhase, open);
      const presentationRotationY = presentationRotationYFor();
      const viewportWidth = getSceneViewportWidth(container.clientWidth, currentPhase);
      const viewportHeight = container.clientHeight;

      const nextAspect = viewportWidth / Math.max(viewportHeight, 1);
      if (Math.abs(camera.aspect - nextAspect) > 0.0001) {
        camera.aspect = nextAspect;
        camera.updateProjectionMatrix();
      }
      renderer.setViewport(0, 0, viewportWidth, viewportHeight);
      renderer.setScissor(0, 0, viewportWidth, viewportHeight);
      renderer.setScissorTest(viewportWidth < container.clientWidth);

      root.position.x = MathUtils.lerp(
        root.position.x,
        targetX,
        0.05,
      );
      root.position.y = MathUtils.lerp(
        root.position.y,
        (currentPhase === "complete" ? 0.02 : 0) + Math.sin(elapsed * 0.55) * 0.035,
        0.04,
      );
      root.scale.setScalar(
        MathUtils.lerp(
          root.scale.x || runtime.fitScale,
          runtime.fitScale * phaseScale,
          0.06,
        ),
      );
      presentationGroup.rotation.x = MathUtils.lerp(
        presentationGroup.rotation.x,
        presentationRotationX,
        0.08,
      );
      presentationGroup.rotation.y = MathUtils.lerp(
        presentationGroup.rotation.y,
        presentationRotationY,
        0.08,
      );
      presentationGroup.rotation.z = MathUtils.lerp(presentationGroup.rotation.z, 0, 0.08);

      orbitTarget.copy(orbitCenterLocal);
      presentationGroup.updateWorldMatrix(true, false);
      presentationGroup.localToWorld(orbitTarget);
      controls.target.lerp(orbitTarget, 0.12);
      controls.autoRotate = !hasInteracted;
      controls.autoRotateSpeed = currentPhase === "streaming" ? 1.1 : 0.55;
      controls.update();

      if (runtime.left) {
        updateHemisphere(
          runtime.left,
          "left",
          currentPhase,
          open,
          currentFrame?.activity_lh ?? null,
          elapsed,
          scratchColor,
        );
      }
      if (runtime.right) {
        updateHemisphere(
          runtime.right,
          "right",
          currentPhase,
          open,
          currentFrame?.activity_rh ?? null,
          elapsed,
          scratchColor,
        );
      }

      renderer.render(scene, camera);
    };

    onResize();
    animate();

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      window.cancelAnimationFrame(rafId);
      domElement.removeEventListener("pointerdown", beginDrag);
      domElement.removeEventListener("pointermove", updateDrag);
      domElement.removeEventListener("pointerup", endDrag);
      domElement.removeEventListener("pointercancel", endDrag);
      controls.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
      disposeHemisphere(runtime.left);
      disposeHemisphere(runtime.right);
    };
  }, []);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
}

async function createHemisphereRuntime(
  side: HemisphereId,
  pialScene: Group,
  inflatedScene: Group,
  vertexToSample: Uint16Array,
  reportStage: (progress: number) => void,
): Promise<HemisphereRuntime> {
  const pialMesh = extractPrimaryMesh(pialScene);
  const inflatedMesh = extractPrimaryMesh(inflatedScene);
  reportStage(0.06);

  const shellSourceRaw = LoopSubdivision.modify(
    pialMesh.geometry.clone(),
    SHELL_SUBDIVISIONS,
    SUBDIVISION_PARAMS,
  );
  reportStage(0.2);
  const shellInflatedSourceRaw = LoopSubdivision.modify(
    inflatedMesh.geometry.clone(),
    SHELL_SUBDIVISIONS,
    SUBDIVISION_PARAMS,
  );
  reportStage(0.34);
  const shellSource = mergeVertices(shellSourceRaw, 1e-4);
  const shellInflatedSource = mergeVertices(shellInflatedSourceRaw, 1e-4);
  shellSourceRaw.dispose();
  shellInflatedSourceRaw.dispose();
  reportStage(0.46);
  shellSource.computeVertexNormals();
  shellInflatedSource.computeVertexNormals();
  reportStage(0.56);

  const shellInflatedPositions = Float32Array.from(
    (shellInflatedSource.getAttribute("position").array as ArrayLike<number>),
  );
  if (shellInflatedPositions.length !== shellSource.getAttribute("position").array.length) {
    throw new Error("Subdivided hemisphere morph targets do not align.");
  }
  const shellGeometry = shellSource.clone();
  shellGeometry.morphAttributes.position = [new BufferAttribute(shellInflatedPositions, 3)];
  shellGeometry.computeVertexNormals();
  reportStage(0.64);

  const outlineGeometry = shellSource.clone();
  outlineGeometry.morphAttributes.position = [new BufferAttribute(shellInflatedPositions, 3)];
  const vertexToSamples = await buildNearestVertexSampleLookup(
    pialMesh.geometry,
    shellGeometry,
    vertexToSample,
    (mappingProgress) => {
      reportStage(0.64 + mappingProgress * 0.22);
    },
  );
  const vertexRegions = buildVertexRegionLookup(vertexToSamples);
  const vertexCount = shellGeometry.getAttribute("position").count;
  const shellColors = new Float32Array(vertexCount * 3);
  const shellColorAttribute = new BufferAttribute(shellColors, 3);
  shellGeometry.setAttribute("color", shellColorAttribute);
  reportStage(0.9);

  const outlineMaterial = new MeshBasicMaterial({
    color: side === "left" ? 0xaab4c0 : 0xaeb7c2,
    transparent: true,
    opacity: 0.16,
    side: BackSide,
    depthWrite: false,
  });

  const shellMaterial = new MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: side === "left" ? 0xd8e1eb : 0xdbe3ec,
    emissiveIntensity: 0.028,
    roughness: 0.78,
    metalness: 0,
    clearcoat: 0.02,
    clearcoatRoughness: 0.86,
    transmission: 0,
    transparent: false,
    side: DoubleSide,
  });

  const outlineMesh = new Mesh(outlineGeometry, outlineMaterial);
  outlineMesh.scale.setScalar(1.008);
  outlineMesh.morphTargetInfluences = [0];

  const shellMesh = new Mesh(shellGeometry, shellMaterial);
  shellMesh.morphTargetInfluences = [0];

  shellGeometry.computeBoundingBox();
  const pivot = shellGeometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
  const surfaceMetrics = computeSurfaceCentroid(shellGeometry);

  outlineMesh.position.copy(pivot).multiplyScalar(-1);
  shellMesh.position.copy(pivot).multiplyScalar(-1);

  const group = new Group();
  group.position.copy(pivot);
  group.add(outlineMesh);
  group.add(shellMesh);
  reportStage(1);

  return {
    group,
    basePosition: pivot.clone(),
    surfaceCentroid: surfaceMetrics.centroid,
    surfaceArea: surfaceMetrics.area,
    outlineMesh,
    shellMesh,
    shellColorAttribute,
    shellColors,
    vertexToSamples,
    vertexRegions,
    vertexCount,
  };
}

function updateHemisphere(
  runtime: HemisphereRuntime,
  side: HemisphereId,
  phase: AnalysisPhase,
  isOpen: boolean,
  activations: number[] | null,
  elapsed: number,
  scratchColor: Color,
) {
  const outlineMaterial = runtime.outlineMesh.material as MeshBasicMaterial;
  const shellMaterial = runtime.shellMesh.material as MeshPhysicalMaterial;
  const shellColorAttribute = runtime.shellColorAttribute;

  const morphTarget = getMorphTarget(phase);
  const spreadFactor = getHemisphereSpread(phase, isOpen);
  const depth = getHemisphereDepth(side, phase, isOpen);
  const direction = side === "left" ? -1 : 1;
  const fanRotation = isOpen ? direction * 1.55 : 0;
  runtime.group.position.x = MathUtils.lerp(
    runtime.group.position.x,
    runtime.basePosition.x * (1 + spreadFactor),
    0.08,
  );
  runtime.group.position.y = MathUtils.lerp(runtime.group.position.y, runtime.basePosition.y, 0.08);
  runtime.group.position.z = MathUtils.lerp(
    runtime.group.position.z,
    runtime.basePosition.z + depth,
    0.08,
  );
  runtime.group.rotation.y = MathUtils.lerp(runtime.group.rotation.y, fanRotation, 0.08);
  runtime.group.rotation.z = MathUtils.lerp(runtime.group.rotation.z, 0, 0.08);

  const outlineInfluence = runtime.outlineMesh.morphTargetInfluences;
  if (outlineInfluence) {
    outlineInfluence[0] = MathUtils.lerp(outlineInfluence[0] ?? 0, morphTarget, 0.08);
  }
  const shellInfluence = runtime.shellMesh.morphTargetInfluences;
  if (shellInfluence) {
    shellInfluence[0] = MathUtils.lerp(shellInfluence[0] ?? 0, morphTarget, 0.08);
  }

  outlineMaterial.opacity =
    phase === "complete" ? 0.14 : phase === "streaming" ? 0.13 : 0.1;
  shellMaterial.emissiveIntensity =
    phase === "streaming" ? 0.05 : phase === "complete" ? 0.034 : 0.024;

  const colors = runtime.shellColors;
  for (let vertexIndex = 0; vertexIndex < runtime.vertexCount; vertexIndex += 1) {
    const sample = runtime.vertexToSamples[vertexIndex];
    const regionIndex = runtime.vertexRegions[vertexIndex];
    const streamed = activations ? activations[sample] : 0;
    const focused = Math.pow(Math.max((streamed - 0.18) / 0.82, 0), 1.35);
    const idle = 0.014 + 0.018 * ((Math.sin(elapsed * 0.84 + vertexIndex * 0.011) + 1) * 0.5);
    const sweep =
      phase === "preparing"
        ? 0.1 * ((Math.sin(elapsed * 4.6 + regionIndex * 0.6 + vertexIndex * 0.003) + 1) * 0.5)
        : 0;

    let intensity = idle;
    if (phase === "streaming") {
      intensity = Math.max(focused, idle * 0.18 + sweep * 0.15);
    } else if (phase === "complete") {
      intensity = Math.max(focused * 0.92, idle * 0.08);
    } else if (phase === "connecting") {
      intensity = idle * 1.15;
    } else if (phase === "error") {
      intensity = idle * 0.08;
    } else {
      intensity += sweep;
    }

    if (intensity < 0.08) {
      scratchColor.copy(NEUTRAL);
    } else if (intensity < 0.28) {
      scratchColor.lerpColors(NEUTRAL, PALE, (intensity - 0.08) / 0.2);
    } else if (intensity < 0.62) {
      scratchColor.lerpColors(PALE, YELLOW, (intensity - 0.28) / 0.34);
    } else {
      const heat = Math.min((intensity - 0.62) / 0.38, 1);
      scratchColor.lerpColors(YELLOW, ORANGE, heat * 0.82);
      if (heat > 0.72) {
        scratchColor.lerp(RED, (heat - 0.72) / 0.28 * 0.4);
      }
    }

    const target = vertexIndex * 3;
    colors[target] = scratchColor.r;
    colors[target + 1] = scratchColor.g;
    colors[target + 2] = scratchColor.b;
  }

  shellColorAttribute.needsUpdate = true;
}

function extractPrimaryMesh(root: Group): Mesh<BufferGeometry, Material | Material[]> {
  let mesh: Mesh<BufferGeometry, Material | Material[]> | null = null;
  root.traverse((child) => {
    const candidate = child as Mesh<BufferGeometry, Material | Material[]>;
    if (!mesh && candidate.isMesh) {
      mesh = candidate;
    }
  });

  if (!mesh) {
    throw new Error("Expected a mesh inside the loaded GLB scene.");
  }

  return mesh;
}

function buildSampleRegionLookup(pointsPerHemisphere: number, regionCounts: number[]) {
  const lookup = new Uint8Array(pointsPerHemisphere);
  let cursor = 0;

  regionCounts.forEach((count, regionIndex) => {
    for (let offset = 0; offset < count; offset += 1) {
      lookup[cursor + offset] = regionIndex;
    }
    cursor += count;
  });

  return lookup;
}

function buildVertexRegionLookup(vertexToSample: Uint16Array) {
  const vertexRegions = new Uint8Array(vertexToSample.length);
  for (let index = 0; index < vertexToSample.length; index += 1) {
    vertexRegions[index] = SAMPLE_REGION_LOOKUP[vertexToSample[index]];
  }
  return vertexRegions;
}

async function buildNearestVertexSampleLookup(
  sourceGeometry: BufferGeometry,
  targetGeometry: BufferGeometry,
  sourceVertexToSample: Uint16Array,
  onProgress?: (progress: number) => void,
) {
  const sourcePosition = sourceGeometry.getAttribute("position") as BufferAttribute | undefined;
  const targetPosition = targetGeometry.getAttribute("position") as BufferAttribute | undefined;

  if (!sourcePosition || !targetPosition) {
    return Uint16Array.from(sourceVertexToSample);
  }

  const bounds = new Box3().setFromBufferAttribute(sourcePosition);
  const boundsSize = bounds.getSize(new Vector3());
  const gridCellSize = Math.max(Math.max(boundsSize.x, boundsSize.y, boundsSize.z) / 26, 0.01);
  const grid = new Map<string, number[]>();
  const sourceVector = new Vector3();
  const targetVector = new Vector3();
  const delta = new Vector3();
  const sourceChunkSize = 3072;
  const targetChunkSize = 2304;
  let lastYield = performance.now();

  for (let sourceIndex = 0; sourceIndex < sourcePosition.count; sourceIndex += 1) {
    sourceVector.fromBufferAttribute(sourcePosition, sourceIndex);
    const key = gridKey(sourceVector, bounds.min, gridCellSize);
    const cell = grid.get(key);
    if (cell) {
      cell.push(sourceIndex);
    } else {
      grid.set(key, [sourceIndex]);
    }

    if (sourceIndex > 0 && sourceIndex % sourceChunkSize === 0) {
      onProgress?.((sourceIndex / sourcePosition.count) * 0.24);
      if (performance.now() - lastYield > 40) {
        lastYield = performance.now();
        await waitForNextFrame();
      }
    }
  }
  onProgress?.(0.24);

  const mapped = new Uint16Array(targetPosition.count);
  for (let targetIndex = 0; targetIndex < targetPosition.count; targetIndex += 1) {
    targetVector.fromBufferAttribute(targetPosition, targetIndex);

    let nearestIndex = -1;
    let nearestDistance = Number.POSITIVE_INFINITY;
    const baseX = Math.floor((targetVector.x - bounds.min.x) / gridCellSize);
    const baseY = Math.floor((targetVector.y - bounds.min.y) / gridCellSize);
    const baseZ = Math.floor((targetVector.z - bounds.min.z) / gridCellSize);

    for (let radius = 0; radius <= 2 && nearestIndex === -1; radius += 1) {
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
          for (let offsetZ = -radius; offsetZ <= radius; offsetZ += 1) {
            if (
              Math.max(Math.abs(offsetX), Math.abs(offsetY), Math.abs(offsetZ)) !== radius
            ) {
              continue;
            }

            const key = `${baseX + offsetX}|${baseY + offsetY}|${baseZ + offsetZ}`;
            const candidates = grid.get(key);
            if (!candidates) {
              continue;
            }

            for (const candidateIndex of candidates) {
              sourceVector.fromBufferAttribute(sourcePosition, candidateIndex);
              const distance = delta.subVectors(targetVector, sourceVector).lengthSq();
              if (distance < nearestDistance) {
                nearestDistance = distance;
                nearestIndex = candidateIndex;
              }
            }
          }
        }
      }
    }

    if (nearestIndex === -1) {
      for (let sourceIndex = 0; sourceIndex < sourcePosition.count; sourceIndex += 1) {
        sourceVector.fromBufferAttribute(sourcePosition, sourceIndex);
        const distance = delta.subVectors(targetVector, sourceVector).lengthSq();
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = sourceIndex;
        }
      }
    }

    mapped[targetIndex] = sourceVertexToSample[Math.max(nearestIndex, 0)];

    if (targetIndex > 0 && targetIndex % targetChunkSize === 0) {
      const normalized = targetIndex / targetPosition.count;
      onProgress?.(0.24 + normalized * 0.76);
      if (performance.now() - lastYield > 40) {
        lastYield = performance.now();
        await waitForNextFrame();
      }
    }
  }
  onProgress?.(1);

  return mapped;
}

function gridKey(position: Vector3, min: Vector3, cellSize: number) {
  const x = Math.floor((position.x - min.x) / cellSize);
  const y = Math.floor((position.y - min.y) / cellSize);
  const z = Math.floor((position.z - min.z) / cellSize);
  return `${x}|${y}|${z}`;
}

function waitForNextFrame() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function computeSurfaceCentroid(geometry: BufferGeometry) {
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const centroid = new Vector3();
  const weightedCentroid = new Vector3();
  const vertexA = new Vector3();
  const vertexB = new Vector3();
  const vertexC = new Vector3();
  const edgeAB = new Vector3();
  const edgeAC = new Vector3();
  const cross = new Vector3();
  let totalArea = 0;

  if (!position) {
    return { centroid, area: totalArea };
  }

  const faceCount = index ? index.count / 3 : position.count / 3;
  for (let faceIndex = 0; faceIndex < faceCount; faceIndex += 1) {
    const lookupBase = faceIndex * 3;
    const vertexIndexA = index ? index.getX(lookupBase) : lookupBase;
    const vertexIndexB = index ? index.getX(lookupBase + 1) : lookupBase + 1;
    const vertexIndexC = index ? index.getX(lookupBase + 2) : lookupBase + 2;

    vertexA.fromBufferAttribute(position, vertexIndexA);
    vertexB.fromBufferAttribute(position, vertexIndexB);
    vertexC.fromBufferAttribute(position, vertexIndexC);

    edgeAB.subVectors(vertexB, vertexA);
    edgeAC.subVectors(vertexC, vertexA);
    cross.crossVectors(edgeAB, edgeAC);
    const triangleArea = cross.length() * 0.5;

    if (triangleArea <= 0) {
      continue;
    }

    centroid.copy(vertexA).add(vertexB).add(vertexC).multiplyScalar(1 / 3);
    weightedCentroid.addScaledVector(centroid, triangleArea);
    totalArea += triangleArea;
  }

  if (totalArea > 0) {
    weightedCentroid.multiplyScalar(1 / totalArea);
  }

  return { centroid: weightedCentroid, area: totalArea };
}

function getMorphTarget(phase: AnalysisPhase) {
  if (phase === "streaming") {
    return 0.03;
  }
  if (phase === "complete") {
    return 0.012;
  }
  if (phase === "preparing") {
    return 0.008;
  }
  if (phase === "connecting") {
    return 0.004;
  }
  return 0;
}

function getHemisphereSpread(phase: AnalysisPhase, isOpen: boolean) {
  const baseSpread =
    phase === "streaming" ? 0.02 : phase === "complete" ? 0.01 : phase === "preparing" ? 0.005 : 0;
  const interactiveSpread = isOpen
    ? phase === "complete"
      ? 0.95
      : phase === "streaming"
        ? 1.05
        : 0.72
    : 0;

  return baseSpread + interactiveSpread;
}

function getHemisphereDepth(side: HemisphereId, phase: AnalysisPhase, isOpen: boolean) {
  if (!isOpen) {
    return 0;
  }

  return 0;
}

function phaseScaleFor(phase: AnalysisPhase, isOpen: boolean) {
  if (phase === "complete") {
    return isOpen ? 0.68 : 0.96;
  }
  if (phase === "streaming") {
    return isOpen ? 0.74 : 1.02;
  }
  return 1.14;
}

function phaseOffsetFor(phase: AnalysisPhase) {
  if (phase === "complete") {
    return 0;
  }
  if (phase === "error") {
    return 0;
  }
  return 0;
}

function getSceneViewportWidth(containerWidth: number, phase: AnalysisPhase) {
  if (phase !== "complete" && phase !== "error") {
    return containerWidth;
  }

  if (containerWidth < 1100) {
    return containerWidth;
  }

  const panelWidth = Math.min(containerWidth * 0.92, 430);
  const panelRightOffset = containerWidth >= 640 ? 32 : 24;
  return Math.max(containerWidth - (panelWidth + panelRightOffset), containerWidth * 0.5);
}

function presentationRotationXFor(phase: AnalysisPhase, isOpen: boolean) {
  if (isOpen) {
    if (phase === "streaming") {
      return 0.08;
    }
    if (phase === "complete") {
      return 0.01;
    }
    if (phase === "error") {
      return 0.03;
    }
    return 0.06;
  }

  return flatRotationFor(phase);
}

function presentationRotationYFor() {
  return 0;
}

function flatRotationFor(phase: AnalysisPhase) {
  if (phase === "streaming") {
    return -1.56;
  }
  if (phase === "complete") {
    return -1.53;
  }
  if (phase === "error") {
    return -1.53;
  }
  return -1.54;
}

function disposeHemisphere(runtime: HemisphereRuntime | null) {
  if (!runtime) {
    return;
  }
  runtime.outlineMesh.geometry.dispose();
  runtime.shellMesh.geometry.dispose();
  (runtime.outlineMesh.material as MeshBasicMaterial).dispose();
  (runtime.shellMesh.material as MeshPhysicalMaterial).dispose();
}
