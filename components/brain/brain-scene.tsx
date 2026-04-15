"use client";

import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  Timer,
} from "three";
import type { Intersection } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LoopSubdivision } from "three-subdivide";
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";

BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
Mesh.prototype.raycast = acceleratedRaycast;

import hoverGuideJson from "@/data/fsaverage5-hcp-hover.json";
import lookupJson from "@/data/fsaverage5-vertex-lookup.json";
import type { BrainHoverInfo, BrainRegionCallout } from "@/lib/brain-inspection";
import {
  describeActivationLevel,
  findParcelIdForTopRegion,
  getParcelCopy,
} from "@/lib/brain-inspection";
import type { BrainGuide, FrameEvent, TopRegion } from "@/lib/schemas";
import type { AnalysisPhase } from "@/lib/store";

type BrainSceneProps = {
  phase: AnalysisPhase;
  frame: FrameEvent | null;
  isOpen: boolean;
  panelVisible: boolean;
  inspectEnabled: boolean;
  onProgress?: (progress: number) => void;
  onReady?: () => void;
  onHoverChange?: (hover: BrainHoverInfo | null) => void;
  calloutRegions?: TopRegion[];
  onCalloutsChange?: (callouts: BrainRegionCallout[]) => void;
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
  hingeGroup: Group;
  basePosition: Vector3;
  surfaceCentroid: Vector3;
  surfaceArea: number;
  outlineMesh: Mesh;
  shellMesh: Mesh;
  innerMesh: Mesh;
  pickMesh: Mesh | null;
  boundaryMesh: LineSegments | null;
  shellColorAttribute: BufferAttribute;
  shellColors: Uint8Array;
  sourceVertexLookup: Uint16Array;
  vertexToSamples: Uint16Array;
  sourceVertexToParcelIds: Uint16Array | null;
  vertexToParcelIds: Uint16Array;
  parcelVertexIndices: Map<number, Uint32Array>;
  parcelCentroids: Map<number, Vector3>;
  vertexRegions: Uint8Array;
  activationState: Float32Array;
  activationPeak: number;
  vertexBands: Float32Array;
  vertexCrowns: Float32Array;
  vertexDepths: Float32Array;
  vertexCount: number;
  splitOffset: number;
};

type HoveredParcel = {
  side: HemisphereId;
  parcelId: number;
};

type HoverResolution = {
  info: BrainHoverInfo;
  hoveredParcel: HoveredParcel;
};

type ProjectedBrainBounds = {
  minX: number;
  maxX: number;
};

const vertexLookup = lookupJson as VertexLookupAsset;
const hoverGuide = hoverGuideJson as BrainGuide;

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
const HOVER_CLEAR_DELAY_S = 0.14;
const BASE_RENDER_PIXEL_RATIO = 1.15;
const SPLIT_RENDER_PIXEL_RATIO = 0.94;
const SPLIT_TRANSITION_RENDER_PIXEL_RATIO = 0.82;
const SPLIT_TRANSITION_SECONDS = 0.9;
const DEFAULT_COLOR_UPDATE_INTERVAL_S = 1 / 36;
const INSPECT_COLOR_UPDATE_INTERVAL_S = 1 / 18;
const SPLIT_POSITION_LERP = 0.055;
const SPLIT_SCENE_DAMP = 5.5;
const SPLIT_CONTROLS_DAMP = 6;
const SPLIT_HEMISPHERE_POSITION_DAMP = 6.6;
const SPLIT_HEMISPHERE_ROTATION_DAMP = 5.7;
const SPLIT_GAP_MULTIPLIER = 1.23;

export default function BrainScene({
  phase,
  frame,
  isOpen,
  panelVisible,
  inspectEnabled,
  onProgress,
  onReady,
  onHoverChange,
  calloutRegions,
  onCalloutsChange,
}: BrainSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  const frameRef = useRef(frame);
  const openRef = useRef(isOpen);
  const panelVisibleRef = useRef(panelVisible);
  const inspectEnabledRef = useRef(inspectEnabled);
  const progressRef = useRef(onProgress);
  const readyRef = useRef(onReady);
  const hoverChangeRef = useRef(onHoverChange);
  const calloutRegionsRef = useRef(calloutRegions);
  const calloutsChangeRef = useRef(onCalloutsChange);

  useEffect(() => {
    phaseRef.current = phase;
    frameRef.current = frame;
    openRef.current = isOpen;
    panelVisibleRef.current = panelVisible;
    inspectEnabledRef.current = inspectEnabled;
    progressRef.current = onProgress;
    readyRef.current = onReady;
    hoverChangeRef.current = onHoverChange;
    calloutRegionsRef.current = calloutRegions;
    calloutsChangeRef.current = onCalloutsChange;
  }, [
    phase,
    frame,
    isOpen,
    panelVisible,
    inspectEnabled,
    onProgress,
    onReady,
    onHoverChange,
    calloutRegions,
    onCalloutsChange,
  ]);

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
    let currentPixelRatio = Math.min(window.devicePixelRatio, BASE_RENDER_PIXEL_RATIO);
    renderer.setPixelRatio(currentPixelRatio);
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
    presentationGroup.rotation.x = presentationRotationXFor(phaseRef.current);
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
    const raycaster = new Raycaster() as Raycaster & { firstHitOnly?: boolean };
    raycaster.firstHitOnly = true;
    const pointerNdc = new Vector2(2, 2);
    const guideData: BrainGuide = hoverGuide;
    const runtime = {
      left: null as HemisphereRuntime | null,
      right: null as HemisphereRuntime | null,
      fitScale: 1,
      fitScaleReady: false,
    };

    let rafId = 0;
    let disposed = false;
    const timer = new Timer();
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
    const pointer = {
      active: false,
      clientX: 0,
      clientY: 0,
    };
    const hoverMeshes: Mesh[] = [];
    const hoverHits: Intersection<Mesh>[] = [];
    let hoveredParcel: HoveredParcel | null = null;
    let lastHoverHitAt = -Infinity;

    let hasInteracted = false;
    let trackedPhase = phaseRef.current;
    let phaseEnteredAt = 0;
    let lastHoverSignature = "";
    let hoverDirty = false;
    let lastColorUpdateAt = -Infinity;
    let lastColorPhase = phaseRef.current;
    let lastColorFrameIndex = -1;
    let lastColorFrameProgress = -1;
    let lastColorHoverKey = "";
    let lastCalloutSignature = "";
    let lastCalloutRegionSignature = "";
    let calloutsDirty = true;
    let lastOpen = openRef.current;
    let splitTransitionUntil = 0;

    const applyResize = (pixelRatio = currentPixelRatio) => {
      currentPixelRatio = pixelRatio;
      const width = container.clientWidth;
      const height = container.clientHeight;
      const viewportWidth = getSceneViewportWidth(width, panelVisibleRef.current);
      renderer.setPixelRatio(pixelRatio);
      camera.aspect = viewportWidth / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.setViewport(0, 0, viewportWidth, height);
      renderer.setScissor(0, 0, viewportWidth, height);
      renderer.setScissorTest(viewportWidth < width);
      calloutsDirty = true;
    };

    const onResize = () => {
      applyResize(currentPixelRatio);
    };

    const resizeObserver = new ResizeObserver(() => {
      onResize();
    });
    resizeObserver.observe(container);

    const domElement = renderer.domElement;
    domElement.style.pointerEvents = "auto";
    domElement.style.cursor = "grab";

    const clearHover = () => {
      pointer.active = false;
      pointerNdc.set(2, 2);
      hoveredParcel = null;
      hoverDirty = false;
      if (lastHoverSignature) {
        lastHoverSignature = "";
        hoverChangeRef.current?.(null);
      }
    };

    const updatePointer = (event: PointerEvent) => {
      if (event.buttons !== 0 || !inspectEnabledRef.current) {
        pointer.active = false;
        hoverDirty = false;
        return;
      }
      const localX = event.offsetX;
      const localY = event.offsetY;
      const viewportWidth = getSceneViewportWidth(domElement.clientWidth, panelVisibleRef.current);
      if (localX < 0 || localY < 0 || localY > domElement.clientHeight || localX > viewportWidth) {
        clearHover();
        return;
      }

      pointer.active = true;
      pointer.clientX = event.clientX;
      pointer.clientY = event.clientY;
      pointerNdc.x = (localX / viewportWidth) * 2 - 1;
      pointerNdc.y = -(localY / domElement.clientHeight) * 2 + 1;
      hoverDirty = true;
    };

    const beginDrag = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }

      clearHover();

      drag.active = true;
      drag.dragged = false;
      drag.pointerId = event.pointerId;
      drag.startX = event.clientX;
      drag.startY = event.clientY;

      domElement.style.cursor = "grabbing";
      if (panelVisibleRef.current) {
        lastCalloutSignature = "";
        calloutsDirty = true;
        calloutsChangeRef.current?.([]);
      }
    };

    const updateDrag = (event: PointerEvent) => {
      updatePointer(event);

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

      drag.active = false;
      drag.pointerId = -1;
      domElement.style.cursor = pointer.active ? "pointer" : "grab";
      hoverDirty = pointer.active;
      if (panelVisibleRef.current) {
        calloutsDirty = true;
      }
    };

    domElement.addEventListener("pointerdown", beginDrag);
    domElement.addEventListener("pointermove", updateDrag);
    domElement.addEventListener("pointerup", endDrag);
    domElement.addEventListener("pointercancel", endDrag);
    domElement.addEventListener("pointerleave", clearHover);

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
        const leftVertexToParcelId = Uint16Array.from(guideData.left.vertexToParcelId);
        const rightVertexToParcelId = Uint16Array.from(guideData.right.vertexToParcelId);

        runtime.left = await createHemisphereRuntime(
          "left",
          leftPial.scene,
          leftInflated.scene,
          LEFT_VERTEX_TO_SAMPLE,
          leftVertexToParcelId,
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
          rightVertexToParcelId,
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
        runtime.fitScale = 0.0153125; // 0.01225 + 25%
        runtime.fitScaleReady = true;
        root.position.x = phaseOffsetFor(phaseRef.current, panelVisibleRef.current);
        processingProgress = 1;
        reportProgress();
        
        // Force pre-compile all materials instantly to bypass WebGL compilation stutter on first transition
        renderer.compile(scene, camera);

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

      timer.update();
      const delta = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();
      const currentPhase = phaseRef.current;
      const currentFrame = frameRef.current;
      const open = openRef.current;
      if (open !== lastOpen) {
        lastOpen = open;
        splitTransitionUntil = elapsed + SPLIT_TRANSITION_SECONDS;
        clearHover();
        calloutsDirty = true;
      }
      const splitTransitionActive = elapsed < splitTransitionUntil;
      const targetPixelRatio = getRenderPixelRatio(
        window.devicePixelRatio,
        open,
        splitTransitionActive,
      );
      if (Math.abs(targetPixelRatio - currentPixelRatio) > 0.015) {
        applyResize(targetPixelRatio);
      }

      const inspectionEnabled = inspectEnabledRef.current && !splitTransitionActive;
      const resolvedRegionLookup = buildResolvedRegionLookup(calloutRegionsRef.current ?? [], guideData);
      const activeCalloutRegions =
        panelVisibleRef.current && inspectionEnabled && currentPhase === "complete"
          ? calloutRegionsRef.current ?? []
          : [];
      const featuredParcels = buildFeaturedParcelLookup(activeCalloutRegions, guideData);
      if (currentPhase !== trackedPhase) {
        trackedPhase = currentPhase;
        phaseEnteredAt = elapsed;
        calloutsDirty = true;
        if (currentPhase === "complete") {
          if (runtime.left) {
            dimActivationState(runtime.left, 0.22);
          }
          if (runtime.right) {
            dimActivationState(runtime.right, 0.22);
          }
        }
      }
      const phaseAge = elapsed - phaseEnteredAt;
      const panelVisible = panelVisibleRef.current;
      const phaseScale = phaseScaleFor(currentPhase, open, panelVisible);
      const targetX = phaseOffsetFor(currentPhase, panelVisible);
      const presentationRotationX = presentationRotationXFor(currentPhase);
      const presentationRotationY = presentationRotationYFor();
      const viewportWidth = getSceneViewportWidth(container.clientWidth, panelVisible);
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
        splitTransitionActive ? SPLIT_POSITION_LERP : 0.08,
      );
      root.position.y = MathUtils.damp(
        root.position.y,
        (currentPhase === "complete" ? 0.02 : 0) +
          (currentPhase === "complete" && panelVisible ? 0 : Math.sin(elapsed * 0.55) * 0.035),
        splitTransitionActive ? SPLIT_SCENE_DAMP : 6,
        delta,
      );
      const currentTargetScale = (runtime.fitScale || 0.0045) * phaseScale;
      root.scale.setScalar(
        MathUtils.damp(
          root.scale.x > 0.0001 ? root.scale.x : currentTargetScale,
          currentTargetScale,
          splitTransitionActive ? SPLIT_SCENE_DAMP : 6,
          delta,
        ),
      );
      presentationGroup.rotation.x = MathUtils.damp(
        presentationGroup.rotation.x,
        presentationRotationX,
        splitTransitionActive ? SPLIT_SCENE_DAMP : 7,
        delta,
      );
      presentationGroup.rotation.y = MathUtils.damp(
        presentationGroup.rotation.y,
        presentationRotationY,
        splitTransitionActive ? SPLIT_SCENE_DAMP : 7,
        delta,
      );
      presentationGroup.rotation.z = MathUtils.damp(
        presentationGroup.rotation.z,
        0,
        splitTransitionActive ? SPLIT_SCENE_DAMP : 7,
        delta,
      );

      orbitTarget.copy(orbitCenterLocal);
      presentationGroup.updateWorldMatrix(true, false);
      presentationGroup.localToWorld(orbitTarget);
      controls.target.set(
        MathUtils.damp(controls.target.x, orbitTarget.x, splitTransitionActive ? SPLIT_CONTROLS_DAMP : 8, delta),
        MathUtils.damp(controls.target.y, orbitTarget.y, splitTransitionActive ? SPLIT_CONTROLS_DAMP : 8, delta),
        MathUtils.damp(controls.target.z, orbitTarget.z, splitTransitionActive ? SPLIT_CONTROLS_DAMP : 8, delta),
      );
      controls.autoRotate =
        !hasInteracted &&
        !panelVisible &&
        !splitTransitionActive &&
        !activeCalloutRegions.length &&
        !pointer.active &&
        !hoveredParcel;
      controls.autoRotateSpeed = currentPhase === "streaming" ? 1.1 : 0.55;
      controls.update();

      if (runtime.left) {
        updateHemispherePose(
          runtime.left,
          "left",
          currentPhase,
          open,
          delta,
          panelVisible,
          splitTransitionActive,
        );
      }
      if (runtime.right) {
        updateHemispherePose(
          runtime.right,
          "right",
          currentPhase,
          open,
          delta,
          panelVisible,
          splitTransitionActive,
        );
      }
      presentationGroup.updateWorldMatrix(false, true);

      if (
        inspectionEnabled &&
        pointer.active &&
        !drag.active &&
        (runtime.left || runtime.right) &&
        hoverDirty
      ) {
        const hover = resolveBrainHover({
          raycaster,
          pointerNdc,
          camera,
          guideData,
          resolvedRegionLookup,
          left: runtime.left,
          right: runtime.right,
          hoverMeshes,
          hoverHits,
          pointerClientX: pointer.clientX,
          pointerClientY: pointer.clientY,
          previousHover: hoveredParcel,
        });

        if (hover) {
          const signature = `${hover.info.hemisphere}|${hover.hoveredParcel.parcelId}`;
          lastHoverHitAt = elapsed;
          domElement.style.cursor = drag.active ? "grabbing" : "pointer";
          if (signature === lastHoverSignature) {
            hoveredParcel = hover.hoveredParcel;
            const tooltip = document.getElementById("brain-hover-tooltip");
            if (tooltip) {
              tooltip.style.transform = `translate3d(${hover.info.clientX + 18}px, ${Math.max(18, hover.info.clientY - 20)}px, 0)`;
            }
          } else {
            hoveredParcel = hover.hoveredParcel;
            lastHoverSignature = signature;
            hoverChangeRef.current?.(hover.info);
          }
        } else if (lastHoverSignature && elapsed - lastHoverHitAt >= HOVER_CLEAR_DELAY_S) {
          clearHover();
        } else if (!drag.active) {
          domElement.style.cursor = "grab";
        }
        hoverDirty = false;
      } else if (!pointer.active && lastHoverSignature && elapsed - lastHoverHitAt >= HOVER_CLEAR_DELAY_S) {
        clearHover();
      } else if (!drag.active) {
        domElement.style.cursor = "grab";
      }

      if (!inspectionEnabled && lastHoverSignature) {
        clearHover();
      }

      if (
        activeCalloutRegions.length &&
        runtime.left &&
        runtime.right &&
        !drag.active
      ) {
        const regionSignature = activeCalloutRegions
          .slice(0, 3)
          .map((region) => `${region.id}:${Math.round((region.fraction ?? 0) * 100)}`)
          .join("|");
        if (calloutsDirty || regionSignature !== lastCalloutRegionSignature) {
          const callouts = buildBrainCallouts({
            regions: activeCalloutRegions.slice(0, 3),
            guideData,
            left: runtime.left,
            right: runtime.right,
            camera,
            viewportWidth,
            viewportHeight,
          });
          const signature = callouts.map((callout) => callout.key).join("|");
          if (signature !== lastCalloutSignature) {
            lastCalloutSignature = signature;
            calloutsChangeRef.current?.(callouts);
          } else if (calloutsDirty) {
            for (const callout of callouts) {
              const wrapper = document.getElementById(`brain-callout-${callout.key}`);
              const line = document.getElementById(`brain-line-${callout.key}`);
              if (wrapper && wrapper.children.length > 1) {
                const cardOffsetX = callout.align === "left" ? -callout.cardWidth : 0;
                const card = wrapper.children[1] as HTMLDivElement;
                card.style.width = `${callout.cardWidth}px`;
                card.style.left = `${callout.cardX + cardOffsetX}px`;
                card.style.top = `${callout.cardY}px`;
                card.style.minHeight = `${callout.cardHeight}px`;
              }
              if (line) {
                line.setAttribute("x1", String(callout.anchorX));
                line.setAttribute("y1", String(callout.anchorY));
                line.setAttribute("x2", String(callout.cardX));
                line.setAttribute("y2", String(callout.connectorY));
              }
            }
          }
          lastCalloutRegionSignature = regionSignature;
          calloutsDirty = false;
        }
      } else if (lastCalloutSignature) {
        lastCalloutSignature = "";
        lastCalloutRegionSignature = "";
        calloutsDirty = true;
        calloutsChangeRef.current?.([]);
      }

      const hoveredKey = hoveredParcel ? `${hoveredParcel.side}:${hoveredParcel.parcelId}` : "";
      const frameIndex = currentFrame?.frame_index ?? -1;
      const frameProgress = currentFrame?.progress ?? -1;
      const colorUpdateInterval = getColorUpdateInterval(
        currentPhase,
        panelVisible,
        open,
        splitTransitionActive,
      );
      const shouldUpdateColors =
        elapsed - lastColorUpdateAt >= colorUpdateInterval ||
        currentPhase !== lastColorPhase ||
        frameIndex !== lastColorFrameIndex ||
        Math.abs(frameProgress - lastColorFrameProgress) >= 0.0005 ||
        hoveredKey !== lastColorHoverKey;

      if (shouldUpdateColors) {
        if (runtime.left) {
          updateHemisphereColors(
            runtime.left,
            "left",
            currentPhase,
            currentFrame?.activity_lh ?? null,
            currentFrame?.progress ?? 0,
            phaseAge,
            elapsed,
            panelVisible,
            featuredParcels.left,
            hoveredParcel?.side === "left" ? hoveredParcel.parcelId : null,
            scratchColor,
          );
        }
        if (runtime.right) {
          updateHemisphereColors(
            runtime.right,
            "right",
            currentPhase,
            currentFrame?.activity_rh ?? null,
            currentFrame?.progress ?? 0,
            phaseAge,
            elapsed,
            panelVisible,
            featuredParcels.right,
            hoveredParcel?.side === "right" ? hoveredParcel.parcelId : null,
            scratchColor,
          );
        }
        lastColorUpdateAt = elapsed;
        lastColorPhase = currentPhase;
        lastColorFrameIndex = frameIndex;
        lastColorFrameProgress = frameProgress;
        lastColorHoverKey = hoveredKey;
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
      domElement.removeEventListener("pointerleave", clearHover);
      hoverChangeRef.current?.(null);
      calloutsChangeRef.current?.([]);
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
  sourceVertexToParcelId: Uint16Array | null,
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
  shellGeometry.computeBoundingBox();
  shellGeometry.computeBoundsTree();
  reportStage(0.64);

  const outlineGeometry = shellSource.clone();
  outlineGeometry.morphAttributes.position = [new BufferAttribute(shellInflatedPositions, 3)];
  const sourceVertexLookup = await buildNearestSourceVertexLookup(
    pialMesh.geometry,
    shellGeometry,
    (mappingProgress) => {
      reportStage(0.64 + mappingProgress * 0.22);
    },
  );
  const vertexToSamples = mapSourceLookup(sourceVertexLookup, vertexToSample);
  const vertexToParcelIds = sourceVertexToParcelId
    ? mapSourceLookup(sourceVertexLookup, sourceVertexToParcelId)
    : new Uint16Array(vertexToSamples.length);
  const vertexRegions = buildVertexRegionLookup(vertexToSamples);
  const vertexCount = shellGeometry.getAttribute("position").count;
  const activationState = new Float32Array(vertexCount);
  const { vertexBands, vertexCrowns, vertexDepths } = buildVertexMotionFields(shellGeometry);
  const shellColors = new Uint8Array(vertexCount * 3);
  const shellColorAttribute = new BufferAttribute(shellColors, 3, true);
  shellColorAttribute.setUsage(DynamicDrawUsage);
  shellGeometry.setAttribute("color", shellColorAttribute);
  const parcelVertexIndices = buildParcelVertexIndexMap(vertexToParcelIds);
  const parcelCentroids = buildParcelCentroids(shellGeometry, parcelVertexIndices);
  const boundaryMesh = buildBoundaryMesh(shellGeometry, vertexToParcelIds);
  reportStage(0.9);

  const outlineMaterial = new MeshBasicMaterial({
    color: side === "left" ? 0xaab4c0 : 0xaeb7c2,
    transparent: true,
    opacity: 0.09,
    side: BackSide,
    depthWrite: false,
  });

  const shellMaterial = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: side === "left" ? 0xd8e1eb : 0xdbe3ec,
    emissiveIntensity: 0.012,
    roughness: 0.9,
    metalness: 0,
    transparent: false,
    side: DoubleSide,
  });

  const innerMaterial = new MeshStandardMaterial({
    color: 0xf2f5f8,
    vertexColors: true,
    emissive: side === "left" ? 0xd6dee7 : 0xdae2ea,
    emissiveIntensity: 0.004,
    roughness: 1,
    metalness: 0,
    transparent: false,
    side: BackSide,
  });

  const outlineMesh = new Mesh(outlineGeometry, outlineMaterial);
  outlineMesh.scale.setScalar(1.008);
  outlineMesh.morphTargetInfluences = [0];

  const shellMesh = new Mesh(shellGeometry, shellMaterial);
  shellMesh.morphTargetInfluences = [0];
  shellMesh.raycast = acceleratedRaycast;
  const innerMesh = new Mesh(shellGeometry, innerMaterial);
  innerMesh.morphTargetInfluences = [0];
  const pickMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  pickMaterial.colorWrite = false;
  const pickMesh = new Mesh(pialMesh.geometry.clone(), pickMaterial);
  pickMesh.layers.set(1);
  pickMesh.raycast = acceleratedRaycast;
  // Keep the picking surface in the scene graph for transforms and raycasts, but never render it.
  pickMesh.visible = false;

  shellGeometry.computeBoundingBox();
  pickMesh.geometry.computeBoundsTree();
  const bounds = shellGeometry.boundingBox?.clone() ?? new Box3();
  const boundsSize = bounds.getSize(new Vector3());
  const centerPivot = bounds.getCenter(new Vector3());
  const hingePivot = centerPivot.clone();
  hingePivot.x = side === "left" ? bounds.max.x : bounds.min.x;
  const surfaceMetrics = computeSurfaceCentroid(shellGeometry);
  const splitOffset = Math.max(boundsSize.y * 0.46, boundsSize.x * 1.15) * SPLIT_GAP_MULTIPLIER;

  outlineMesh.position.copy(hingePivot).multiplyScalar(-1);
  shellMesh.position.copy(hingePivot).multiplyScalar(-1);
  innerMesh.position.copy(hingePivot).multiplyScalar(-1);
  pickMesh.position.copy(hingePivot).multiplyScalar(-1);
  outlineMesh.matrixAutoUpdate = false;
  shellMesh.matrixAutoUpdate = false;
  innerMesh.matrixAutoUpdate = false;
  pickMesh.matrixAutoUpdate = false;
  outlineMesh.updateMatrix();
  shellMesh.updateMatrix();
  innerMesh.updateMatrix();
  pickMesh.updateMatrix();

  const group = new Group();
  group.position.copy(centerPivot);
  const hingeGroup = new Group();
  hingeGroup.position.copy(hingePivot).sub(centerPivot);
  hingeGroup.add(outlineMesh);
  hingeGroup.add(innerMesh);
  hingeGroup.add(shellMesh);
  hingeGroup.add(pickMesh);
  if (boundaryMesh) {
    boundaryMesh.position.copy(hingePivot).multiplyScalar(-1);
    boundaryMesh.matrixAutoUpdate = false;
    boundaryMesh.updateMatrix();
    hingeGroup.add(boundaryMesh);
  }
  group.add(hingeGroup);
  reportStage(1);

  return {
    group,
    hingeGroup,
    basePosition: centerPivot.clone(),
    surfaceCentroid: surfaceMetrics.centroid,
    surfaceArea: surfaceMetrics.area,
    outlineMesh,
    shellMesh,
    innerMesh,
    pickMesh,
    boundaryMesh,
    shellColorAttribute,
    shellColors,
    sourceVertexLookup,
    vertexToSamples,
    sourceVertexToParcelIds: sourceVertexToParcelId,
    vertexToParcelIds,
    parcelVertexIndices,
    parcelCentroids,
    vertexRegions,
    activationState,
    activationPeak: 1,
    vertexBands,
    vertexCrowns,
    vertexDepths,
    vertexCount,
    splitOffset,
  };
}

function updateHemispherePose(
  runtime: HemisphereRuntime,
  side: HemisphereId,
  phase: AnalysisPhase,
  isOpen: boolean,
  delta: number,
  panelVisible: boolean,
  splitTransitionActive: boolean,
) {
  const outlineMaterial = runtime.outlineMesh.material as MeshBasicMaterial;
  const shellMaterial = runtime.shellMesh.material as MeshStandardMaterial;
  const innerMaterial = runtime.innerMesh.material as MeshStandardMaterial;
  const boundaryMaterial = runtime.boundaryMesh?.material as LineBasicMaterial | undefined;

  const morphTarget = getMorphTarget(phase);
  const spreadFactor = getHemisphereSpread(phase, isOpen);
  const depth = getHemisphereDepth(side, phase, isOpen);
  const fanRotation = getHemisphereFanRotation(side, isOpen);
  const direction = side === "left" ? -1 : 1;
  runtime.group.position.x = MathUtils.damp(
    runtime.group.position.x,
    runtime.basePosition.x +
      runtime.basePosition.x * spreadFactor +
      direction * getHemisphereSplitOffset(runtime, isOpen),
    splitTransitionActive ? SPLIT_HEMISPHERE_POSITION_DAMP : 8,
    delta,
  );
  runtime.group.position.y = MathUtils.damp(
    runtime.group.position.y,
    runtime.basePosition.y,
    splitTransitionActive ? SPLIT_HEMISPHERE_POSITION_DAMP : 8,
    delta,
  );
  runtime.group.position.z = MathUtils.damp(
    runtime.group.position.z,
    runtime.basePosition.z + depth,
    splitTransitionActive ? SPLIT_HEMISPHERE_POSITION_DAMP : 8,
    delta,
  );
  runtime.hingeGroup.rotation.y = MathUtils.damp(
    runtime.hingeGroup.rotation.y,
    0,
    splitTransitionActive ? SPLIT_HEMISPHERE_ROTATION_DAMP : 8,
    delta,
  );
  runtime.hingeGroup.rotation.z = MathUtils.damp(
    runtime.hingeGroup.rotation.z,
    fanRotation,
    splitTransitionActive ? SPLIT_HEMISPHERE_ROTATION_DAMP : 8,
    delta,
  );

  const outlineInfluence = runtime.outlineMesh.morphTargetInfluences;
  if (outlineInfluence) {
    outlineInfluence[0] = MathUtils.damp(
      outlineInfluence[0] ?? 0,
      morphTarget,
      splitTransitionActive ? SPLIT_HEMISPHERE_ROTATION_DAMP : 8,
      delta,
    );
  }
  const shellInfluence = runtime.shellMesh.morphTargetInfluences;
  if (shellInfluence) {
    shellInfluence[0] = MathUtils.damp(
      shellInfluence[0] ?? 0,
      morphTarget,
      splitTransitionActive ? SPLIT_HEMISPHERE_ROTATION_DAMP : 8,
      delta,
    );
  }
  const innerInfluence = runtime.innerMesh.morphTargetInfluences;
  if (innerInfluence) {
    innerInfluence[0] = MathUtils.damp(
      innerInfluence[0] ?? 0,
      morphTarget,
      splitTransitionActive ? SPLIT_HEMISPHERE_ROTATION_DAMP : 8,
      delta,
    );
  }

  outlineMaterial.opacity =
    phase === "complete" ? 0.085 : phase === "streaming" ? 0.11 : phase === "preparing" ? 0.11 : 0.095;
  runtime.innerMesh.visible = false;
  if (runtime.boundaryMesh) {
    runtime.boundaryMesh.visible = false;
  }
  if (boundaryMaterial) {
    boundaryMaterial.opacity = 0;
  }
  shellMaterial.emissiveIntensity =
    phase === "streaming"
      ? 0.028
      : phase === "preparing"
        ? 0.024
        : phase === "complete"
          ? 0.016
          : 0.012;
  innerMaterial.emissiveIntensity =
    isOpen
      ? phase === "streaming"
        ? 0.018
        : phase === "complete"
          ? 0.014
          : phase === "preparing"
            ? 0.016
            : 0.012
      : 0;
}

function updateHemisphereColors(
  runtime: HemisphereRuntime,
  side: HemisphereId,
  phase: AnalysisPhase,
  activations: number[] | null,
  frameProgress: number,
  phaseAge: number,
  elapsed: number,
  panelVisible: boolean,
  featuredParcels: Map<number, number>,
  hoveredParcelId: number | null,
  scratchColor: Color,
) {
  const shellColorAttribute = runtime.shellColorAttribute;
  const colors = runtime.shellColors;
  const smoothedFrameProgress = MathUtils.smootherstep(frameProgress, 0, 1);
  const completionReveal = MathUtils.smootherstep(Math.min(phaseAge / 1.18, 1), 0, 1);
  let peakIntensity = 1e-6;
  for (let vertexIndex = 0; vertexIndex < runtime.vertexCount; vertexIndex += 1) {
    const sample = runtime.vertexToSamples[vertexIndex];
    const regionIndex = runtime.vertexRegions[vertexIndex];
    const streamed = activations ? activations[sample] : 0;
    const focused = Math.pow(Math.max((streamed - 0.14) / 0.86, 0), 1.22);
    const band = runtime.vertexBands[vertexIndex];
    const crown = runtime.vertexCrowns[vertexIndex];
    const depthSignal = runtime.vertexDepths[vertexIndex];
    const idle =
      0.018 +
      0.018 * ((Math.sin(elapsed * 0.72 + crown * 4.9 + vertexIndex * 0.0024) + 1) * 0.5);
    const connectingSweep =
      0.18 *
      Math.pow(
        ((Math.sin(elapsed * 2.18 - band * 6.8 + depthSignal * 1.6 + directionOffset(side)) + 1) *
          0.5),
        2.25,
      );
    const preparingSweep =
      0.24 *
      Math.pow(
        ((Math.sin(elapsed * 4.08 - band * 10.6 + crown * 5.7 + regionIndex * 0.34) + 1) * 0.5),
        2.35,
      );
    const depthSweep =
      0.07 * Math.pow(((Math.sin(elapsed * 3.2 + depthSignal * 7.2 - crown * 2.4) + 1) * 0.5), 2.1);

    let targetIntensity = idle;
    if (phase === "connecting") {
      targetIntensity = 0.055 + connectingSweep + depthSweep * 0.62 + idle * 0.45;
    } else if (phase === "preparing") {
      targetIntensity = 0.065 + preparingSweep + connectingSweep * 0.44 + depthSweep * 0.5;
    } else if (phase === "streaming") {
      const easedFocus = focused * (0.26 + smoothedFrameProgress * 0.74);
      const anticipation = preparingSweep * (1 - smoothedFrameProgress * 0.82);
      targetIntensity = Math.max(easedFocus, 0.04 + anticipation * 0.45 + idle * 0.16);
    } else if (phase === "complete") {
      const revealFloor = idle * (0.08 + completionReveal * 0.08);
      const revealFocus = focused * (0.12 + completionReveal * 0.88);
      const settlePulse =
        panelVisible
          ? 0
          : (1 - completionReveal) *
            0.1 *
            Math.pow(
              ((Math.sin(elapsed * 4.2 - band * 10.8 + crown * 4.7 + regionIndex * 0.22) + 1) * 0.5),
              2.25,
            );
      targetIntensity = panelVisible
        ? Math.max(focused * 0.94, idle * 0.08)
        : Math.max(revealFocus, revealFloor + settlePulse);
    } else if (phase === "error") {
      targetIntensity = idle * 0.05;
    }

    const smoothing =
      phase === "streaming"
        ? 0.11
        : phase === "complete"
          ? MathUtils.lerp(0.045, 0.085, completionReveal)
          : phase === "preparing"
            ? 0.14
            : phase === "connecting"
              ? 0.12
              : 0.085;
    const intensity = (runtime.activationState[vertexIndex] = MathUtils.lerp(
      runtime.activationState[vertexIndex],
      targetIntensity,
      smoothing,
    ));
    peakIntensity = Math.max(peakIntensity, intensity);

    if (intensity < 0.07) {
      scratchColor.copy(NEUTRAL);
    } else if (intensity < 0.24) {
      scratchColor.lerpColors(NEUTRAL, PALE, (intensity - 0.07) / 0.17);
    } else if (intensity < 0.58) {
      scratchColor.lerpColors(PALE, YELLOW, (intensity - 0.24) / 0.34);
    } else {
      const heat = Math.min((intensity - 0.58) / 0.42, 1);
      scratchColor.lerpColors(YELLOW, ORANGE, heat * 0.82);
      if (heat > 0.72) {
        scratchColor.lerp(RED, (heat - 0.72) / 0.28 * 0.4);
      }
    }

    if (hoveredParcelId !== null) {
      const isHoveredParcel = runtime.vertexToParcelIds[vertexIndex] === hoveredParcelId;
      if (isHoveredParcel) {
        const hoverStrength = Math.max(0.34, Math.min(0.82, intensity * 0.9 + 0.24));
        scratchColor.lerpColors(PALE, RED, hoverStrength);
      } else {
        scratchColor.lerp(NEUTRAL, 0.88);
      }
    } else if (panelVisible) {
      const featuredWeight = featuredParcels.get(runtime.vertexToParcelIds[vertexIndex]) ?? 0;
      if (featuredWeight > 0) {
        const featureColor = featuredWeight >= 0.72 ? ORANGE : YELLOW;
        scratchColor.lerp(featureColor, MathUtils.lerp(0.22, 0.52, featuredWeight));
      }
    }

    const target = vertexIndex * 3;
    colors[target] = Math.round(scratchColor.r * 255);
    colors[target + 1] = Math.round(scratchColor.g * 255);
    colors[target + 2] = Math.round(scratchColor.b * 255);
  }

  runtime.activationPeak = peakIntensity;
  shellColorAttribute.needsUpdate = true;
}

function dimActivationState(runtime: HemisphereRuntime, factor: number) {
  for (let index = 0; index < runtime.activationState.length; index += 1) {
    runtime.activationState[index] *= factor;
  }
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

function buildVertexMotionFields(geometry: BufferGeometry) {
  const position = geometry.getAttribute("position") as BufferAttribute | undefined;
  const vertexCount = position?.count ?? 0;
  const vertexBands = new Float32Array(vertexCount);
  const vertexCrowns = new Float32Array(vertexCount);
  const vertexDepths = new Float32Array(vertexCount);

  if (!position || vertexCount === 0) {
    return { vertexBands, vertexCrowns, vertexDepths };
  }

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox ?? new Box3().setFromBufferAttribute(position);
  const boundsSize = bounds.getSize(new Vector3());
  const inverseX = 1 / Math.max(boundsSize.x, 1e-6);
  const inverseY = 1 / Math.max(boundsSize.y, 1e-6);
  const inverseZ = 1 / Math.max(boundsSize.z, 1e-6);
  const vertex = new Vector3();

  for (let index = 0; index < vertexCount; index += 1) {
    vertex.fromBufferAttribute(position, index);
    vertexBands[index] = (vertex.x - bounds.min.x) * inverseX;
    vertexCrowns[index] = (vertex.y - bounds.min.y) * inverseY;
    vertexDepths[index] = (vertex.z - bounds.min.z) * inverseZ;
  }

  return { vertexBands, vertexCrowns, vertexDepths };
}

async function buildNearestSourceVertexLookup(
  sourceGeometry: BufferGeometry,
  targetGeometry: BufferGeometry,
  onProgress?: (progress: number) => void,
) {
  const sourcePosition = sourceGeometry.getAttribute("position") as BufferAttribute | undefined;
  const targetPosition = targetGeometry.getAttribute("position") as BufferAttribute | undefined;

  if (!sourcePosition || !targetPosition) {
    return new Uint16Array(targetGeometry.getAttribute("position")?.count ?? 0);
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

    mapped[targetIndex] = Math.max(nearestIndex, 0);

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

function mapSourceLookup(sourceLookup: Uint16Array, sourceValues: Uint16Array) {
  const mapped = new Uint16Array(sourceLookup.length);
  for (let index = 0; index < sourceLookup.length; index += 1) {
    mapped[index] = sourceValues[sourceLookup[index]] ?? 0;
  }
  return mapped;
}

function buildParcelVertexIndexMap(vertexToParcelIds: Uint16Array) {
  const grouped = new Map<number, number[]>();
  for (let index = 0; index < vertexToParcelIds.length; index += 1) {
    const parcelId = vertexToParcelIds[index];
    if (parcelId <= 0) {
      continue;
    }
    const existing = grouped.get(parcelId);
    if (existing) {
      existing.push(index);
    } else {
      grouped.set(parcelId, [index]);
    }
  }

  const mapped = new Map<number, Uint32Array>();
  for (const [parcelId, indices] of grouped.entries()) {
    mapped.set(parcelId, Uint32Array.from(indices));
  }
  return mapped;
}

function buildParcelCentroids(
  geometry: BufferGeometry,
  parcelVertexIndices: Map<number, Uint32Array>,
) {
  const position = geometry.getAttribute("position") as BufferAttribute | undefined;
  const centroids = new Map<number, Vector3>();
  if (!position) {
    return centroids;
  }

  const vertex = new Vector3();
  for (const [parcelId, indices] of parcelVertexIndices.entries()) {
    if (!indices.length) {
      continue;
    }
    const centroid = new Vector3();
    for (let index = 0; index < indices.length; index += 1) {
      vertex.fromBufferAttribute(position, indices[index]);
      centroid.add(vertex);
    }
    centroid.multiplyScalar(1 / indices.length);
    centroids.set(parcelId, centroid);
  }
  return centroids;
}

function buildBoundaryMesh(geometry: BufferGeometry, vertexToParcelIds: Uint16Array) {
  const position = geometry.getAttribute("position") as BufferAttribute | undefined;
  const index = geometry.getIndex();
  if (!position || !index) {
    return null;
  }

  const edges = new Set<string>();
  const vertices: number[] = [];
  const point = new Vector3();
  const addEdge = (a: number, b: number) => {
    if (vertexToParcelIds[a] <= 0 || vertexToParcelIds[b] <= 0) {
      return;
    }
    if (vertexToParcelIds[a] === vertexToParcelIds[b]) {
      return;
    }
    const start = Math.min(a, b);
    const end = Math.max(a, b);
    const key = `${start}|${end}`;
    if (edges.has(key)) {
      return;
    }
    edges.add(key);
    point.fromBufferAttribute(position, a);
    vertices.push(point.x, point.y, point.z);
    point.fromBufferAttribute(position, b);
    vertices.push(point.x, point.y, point.z);
  };

  for (let triangle = 0; triangle < index.count; triangle += 3) {
    const a = index.getX(triangle);
    const b = index.getX(triangle + 1);
    const c = index.getX(triangle + 2);
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  if (!vertices.length) {
    return null;
  }

  const boundaryGeometry = new BufferGeometry();
  boundaryGeometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
  const boundaryMaterial = new LineBasicMaterial({
    color: 0xb3bdca,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  boundaryMaterial.depthTest = false;
  const boundaryMesh = new LineSegments(boundaryGeometry, boundaryMaterial);
  boundaryMesh.renderOrder = 5;
  return boundaryMesh;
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
  const interactiveSpread = isOpen ? 0.04 : 0;

  return baseSpread + interactiveSpread;
}

function getHemisphereDepth(side: HemisphereId, phase: AnalysisPhase, isOpen: boolean) {
  if (!isOpen) {
    return 0;
  }

  return 0;
}

function getHemisphereFanRotation(side: HemisphereId, isOpen: boolean) {
  if (!isOpen) {
    return 0;
  }

  // The presentation group already tips the cortex nearly flat. Fan around local Z so the medial walls
  // actually yaw toward the camera instead of spinning in screen-space around the view axis.
  const direction = side === "left" ? -1 : 1;
  return direction * -(Math.PI / 2);
}

function getHemisphereSplitOffset(
  runtime: HemisphereRuntime,
  isOpen: boolean,
) {
  if (!isOpen) {
    return 0;
  }

  return runtime.splitOffset;
}

function phaseScaleFor(phase: AnalysisPhase, isOpen: boolean, panelVisible: boolean) {
  if (phase === "complete") {
    if (!panelVisible) {
      return isOpen ? 0.63 : 0.98;
    }
    return isOpen ? 0.53 : 0.9;
  }
  if (phase === "streaming") {
    return isOpen ? 0.7 : 0.95;
  }
  return 1.04;
}

function phaseOffsetFor(phase: AnalysisPhase, panelVisible: boolean) {
  if ((phase === "complete" || phase === "error") && panelVisible) {
    return 0;
  }
  return 0;
}

function getRenderPixelRatio(
  devicePixelRatio: number,
  isOpen: boolean,
  splitTransitionActive: boolean,
) {
  const maxRatio = splitTransitionActive
    ? SPLIT_TRANSITION_RENDER_PIXEL_RATIO
    : isOpen
      ? SPLIT_RENDER_PIXEL_RATIO
      : BASE_RENDER_PIXEL_RATIO;
  return Math.min(devicePixelRatio, maxRatio);
}

function getColorUpdateInterval(
  phase: AnalysisPhase,
  panelVisible: boolean,
  isOpen: boolean,
  splitTransitionActive: boolean,
) {
  if (splitTransitionActive) {
    return Number.POSITIVE_INFINITY;
  }

  if (phase === "complete" && panelVisible) {
    return isOpen ? INSPECT_COLOR_UPDATE_INTERVAL_S : DEFAULT_COLOR_UPDATE_INTERVAL_S;
  }

  return DEFAULT_COLOR_UPDATE_INTERVAL_S;
}

function getSceneViewportWidth(containerWidth: number, panelVisible: boolean) {
  if (!panelVisible) {
    return containerWidth;
  }

  if (containerWidth < 1100) {
    return containerWidth;
  }

  const panelWidth = Math.min(containerWidth * 0.92, 430);
  const panelRightOffset = containerWidth >= 640 ? 32 : 24;
  return Math.max(containerWidth - (panelWidth + panelRightOffset), containerWidth * 0.5);
}

function presentationRotationXFor(phase: AnalysisPhase) {
  return flatRotationFor(phase);
}

function presentationRotationYFor() {
  return Math.PI;
}

function flatRotationFor(phase: AnalysisPhase) {
  if (phase === "streaming") {
    return 1.56;
  }
  if (phase === "complete") {
    return 1.53;
  }
  if (phase === "error") {
    return 1.53;
  }
  return 1.54;
}

function buildBrainCallouts({
  regions,
  guideData,
  left,
  right,
  camera,
  viewportWidth,
  viewportHeight,
}: {
  regions: TopRegion[];
  guideData: BrainGuide;
  left: HemisphereRuntime;
  right: HemisphereRuntime;
  camera: PerspectiveCamera;
  viewportWidth: number;
  viewportHeight: number;
}) {
  const worldPoint = new Vector3();
  const projected = new Vector3();
  const baseCallouts: BrainRegionCallout[] = [];
  const brainBounds = estimateProjectedBrainBounds({
    left,
    right,
    camera,
    viewportWidth,
    viewportHeight,
  });

  for (const region of regions) {
    const hemisphere = region.hemisphere === "RH" ? "RH" : "LH";
    const runtime = hemisphere === "LH" ? left : right;
    const parcelId = findParcelIdForTopRegion(region, guideData);
    if (!parcelId) {
      continue;
    }
    const centroid = runtime.parcelCentroids.get(parcelId);
    if (!centroid) {
      continue;
    }

    worldPoint.copy(centroid);
    runtime.shellMesh.localToWorld(worldPoint);
    projected.copy(worldPoint).project(camera);
    if (projected.z > 1.1 || projected.z < -1.1) {
      continue;
    }

    const anchorX = (projected.x * 0.5 + 0.5) * viewportWidth;
    const anchorY = (-projected.y * 0.5 + 0.5) * viewportHeight;
    const parcelCopy = getParcelCopy(guideData, parcelId, hemisphere);

    const callout: BrainRegionCallout = {
      key: `${hemisphere}-${parcelId}`,
      hemisphere,
      parcelName: parcelCopy.parcelName,
      systemLabel: region.system_label ?? parcelCopy.systemLabel,
      roleLabel: region.role_label ?? parcelCopy.roleLabel,
      roleDescription: region.role_description ?? parcelCopy.roleDescription,
      activationFraction: region.fraction ?? 0,
      activationLabel: describeActivationLevel(region.fraction ?? 0),
      anchorX,
      anchorY,
      cardX: 0,
      cardY: 0,
      cardWidth: 0,
      cardHeight: 0,
      connectorY: anchorY,
      align: anchorX < viewportWidth * 0.5 ? "left" : "right",
    };
    baseCallouts.push(callout);
  }

  return positionCalloutsByShortestConnectors(
    baseCallouts,
    viewportWidth,
    viewportHeight,
    brainBounds,
  );
}

function estimateProjectedBrainBounds({
  left,
  right,
  camera,
  viewportWidth,
  viewportHeight,
}: {
  left: HemisphereRuntime;
  right: HemisphereRuntime;
  camera: PerspectiveCamera;
  viewportWidth: number;
  viewportHeight: number;
}) {
  const worldPoint = new Vector3();
  const projected = new Vector3();
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let visiblePoints = 0;

  for (const runtime of [left, right]) {
    for (const centroid of runtime.parcelCentroids.values()) {
      worldPoint.copy(centroid);
      runtime.shellMesh.localToWorld(worldPoint);
      projected.copy(worldPoint).project(camera);
      if (projected.z > 1.1 || projected.z < -1.1) {
        continue;
      }
      const x = (projected.x * 0.5 + 0.5) * viewportWidth;
      const y = (-projected.y * 0.5 + 0.5) * viewportHeight;
      if (y < 0 || y > viewportHeight) {
        continue;
      }
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      visiblePoints += 1;
    }
  }

  if (!visiblePoints) {
    return {
      minX: viewportWidth * 0.34,
      maxX: viewportWidth * 0.66,
    };
  }

  return {
    minX,
    maxX,
  };
}

function buildResolvedRegionLookup(regions: TopRegion[], guideData: BrainGuide) {
  const lookup = new Map<string, TopRegion>();
  for (const region of regions) {
    const parcelId = findParcelIdForTopRegion(region, guideData);
    const hemisphere = region.hemisphere === "RH" ? "RH" : "LH";
    if (!parcelId) {
      continue;
    }
    lookup.set(`${hemisphere}:${parcelId}`, region);
  }
  return lookup;
}

function positionCalloutsForSide(
  callouts: BrainRegionCallout[],
  side: "left" | "right",
  viewportWidth: number,
  viewportHeight: number,
  brainBounds: ProjectedBrainBounds,
) {
  const cardWidth = viewportWidth < 920 ? 196 : viewportWidth < 1160 ? 208 : 220;
  const lineWidthScale = cardWidth / 220;
  const sorted = [...callouts]
    .map((callout) => ({
      callout,
      cardHeight: estimateCalloutHeight(callout, lineWidthScale),
    }))
    .sort((a, b) => a.callout.anchorY - b.callout.anchorY);
  const margin = viewportWidth < 920 ? 16 : 24;
  const minY = 32;
  const stackGap = viewportHeight < 760 ? 16 : 20;
  const centerGap = viewportWidth < 920 ? 28 : 36;
  const railGap = viewportWidth < 920 ? 18 : 28;
  const halfWidth = viewportWidth * 0.5;
  const minLeftColumnRight = margin + cardWidth;
  const maxLeftColumnRight = Math.max(minLeftColumnRight, halfWidth - centerGap);
  const minRightColumnLeft = Math.min(
    viewportWidth - margin - cardWidth,
    halfWidth + centerGap,
  );
  const maxRightColumnLeft = viewportWidth - margin - cardWidth;
  const leftColumnRight = MathUtils.clamp(
    brainBounds.minX - railGap,
    minLeftColumnRight,
    maxLeftColumnRight,
  );
  const rightColumnLeft = MathUtils.clamp(
    brainBounds.maxX + railGap,
    minRightColumnLeft,
    maxRightColumnLeft,
  );

  const positions = sorted.map(({ callout, cardHeight }) => {
    const preferredTop = callout.anchorY - Math.min(64, 36 + cardHeight * 0.14);
    const maxTop = Math.max(minY, viewportHeight - margin - cardHeight);
    return MathUtils.clamp(preferredTop, minY, maxTop);
  });

  for (let iter = 0; iter < 4; iter += 1) {
    for (let i = 1; i < positions.length; i += 1) {
      const minimumTop = positions[i - 1] + sorted[i - 1].cardHeight + stackGap;
      if (positions[i] < minimumTop) {
        positions[i] = minimumTop;
      }
    }
    for (let i = positions.length - 1; i >= 0; i -= 1) {
      const maxTop = Math.max(minY, viewportHeight - margin - sorted[i].cardHeight);
      positions[i] = MathUtils.clamp(positions[i], minY, maxTop);
      if (i > 0) {
        positions[i - 1] = Math.min(
          positions[i - 1],
          positions[i] - sorted[i - 1].cardHeight - stackGap,
        );
      }
    }
  }

  return sorted.map(({ callout, cardHeight }, index) => {
    const cardY = positions[index];
    const cardX = side === "left" ? leftColumnRight : rightColumnLeft;
    const connectorY = MathUtils.clamp(
      callout.anchorY,
      cardY + 36,
      cardY + Math.max(36, cardHeight - 36),
    );

    return {
      ...callout,
      align: side === "left" ? ("left" as const) : ("right" as const),
      cardX,
      cardY,
      cardWidth,
      cardHeight,
      connectorY,
    };
  });
}

function positionCalloutsByShortestConnectors(
  callouts: BrainRegionCallout[],
  viewportWidth: number,
  viewportHeight: number,
  brainBounds: ProjectedBrainBounds,
) {
  if (callouts.length <= 0) {
    return [];
  }

  let bestLayout: BrainRegionCallout[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  const combinations = 1 << callouts.length;

  for (let mask = 0; mask < combinations; mask += 1) {
    const leftSide: BrainRegionCallout[] = [];
    const rightSide: BrainRegionCallout[] = [];

    callouts.forEach((callout, index) => {
      if (mask & (1 << index)) {
        rightSide.push(callout);
      } else {
        leftSide.push(callout);
      }
    });

    const layout = [
      ...positionCalloutsForSide(leftSide, "left", viewportWidth, viewportHeight, brainBounds),
      ...positionCalloutsForSide(rightSide, "right", viewportWidth, viewportHeight, brainBounds),
    ];
    const score = scoreCalloutLayout(layout);

    if (score < bestScore) {
      bestScore = score;
      bestLayout = layout;
    }
  }

  return bestLayout;
}

function scoreCalloutLayout(callouts: BrainRegionCallout[]) {
  let score = 0;
  const sideCounts = {
    left: 0,
    right: 0,
  };

  for (const callout of callouts) {
    sideCounts[callout.align] += 1;
    const connectorLength = Math.hypot(
      callout.cardX - callout.anchorX,
      callout.connectorY - callout.anchorY,
    );
    const verticalDisplacement = Math.abs(callout.connectorY - callout.anchorY);
    score += connectorLength + verticalDisplacement * 0.55;
  }

  if (sideCounts.left === 0 || sideCounts.right === 0) {
    score += callouts.length > 1 ? 90 : 0;
  }

  return score;
}

function estimateCalloutHeight(callout: BrainRegionCallout, lineWidthScale: number) {
  const titleLines = estimateTextLines(
    callout.parcelName,
    Math.max(14, Math.round(18 * lineWidthScale)),
  );
  const roleLines = estimateTextLines(
    callout.roleLabel,
    Math.max(18, Math.round(24 * lineWidthScale)),
  );
  const systemLines = estimateTextLines(
    callout.systemLabel,
    Math.max(16, Math.round(20 * lineWidthScale)),
  );
  const bodyLines = estimateTextLines(
    callout.roleDescription,
    Math.max(22, Math.round(28 * lineWidthScale)),
  );
  return Math.max(
    196,
    112 +
      titleLines * 22 +
      Math.max(0, roleLines - 1) * 18 +
      Math.max(0, systemLines - 1) * 18 +
      bodyLines * 22,
  );
}

function estimateTextLines(text: string, charactersPerLine: number) {
  return Math.max(1, Math.ceil(text.trim().length / charactersPerLine));
}

function buildFeaturedParcelLookup(regions: TopRegion[], guideData: BrainGuide) {
  const featured = {
    left: new Map<number, number>(),
    right: new Map<number, number>(),
  };

  for (const region of regions) {
    const parcelId = findParcelIdForTopRegion(region, guideData);
    if (!parcelId) {
      continue;
    }
    const weight = Math.max(0, Math.min(region.fraction ?? 0, 1));
    if (region.hemisphere === "RH") {
      featured.right.set(parcelId, weight);
    } else {
      featured.left.set(parcelId, weight);
    }
  }

  return featured;
}

function resolveBrainHover({
  raycaster,
  pointerNdc,
  camera,
  guideData,
  resolvedRegionLookup,
  left,
  right,
  hoverMeshes,
  hoverHits,
  pointerClientX,
  pointerClientY,
  previousHover,
}: {
  raycaster: Raycaster;
  pointerNdc: Vector2;
  camera: PerspectiveCamera;
  guideData: BrainGuide;
  resolvedRegionLookup: Map<string, TopRegion>;
  left: HemisphereRuntime | null;
  right: HemisphereRuntime | null;
  hoverMeshes: Mesh[];
  hoverHits: Intersection<Mesh>[];
  pointerClientX: number;
  pointerClientY: number;
  previousHover: HoveredParcel | null;
}): HoverResolution | null {
  hoverMeshes.length = 0;
  if (left) {
    hoverMeshes.push(left.pickMesh ?? left.shellMesh);
  }
  if (right) {
    hoverMeshes.push(right.pickMesh ?? right.shellMesh);
  }
  if (!hoverMeshes.length) {
    return null;
  }

  raycaster.setFromCamera(pointerNdc, camera);
  raycaster.layers.set(1);
  hoverHits.length = 0;
  raycaster.intersectObjects(hoverMeshes, false, hoverHits);
  const hit = hoverHits[0];
  hoverHits.length = 0;
  if (!hit) {
    return null;
  }

  const match =
    hit.object === left?.pickMesh || hit.object === left?.shellMesh
      ? { runtime: left, hemisphere: "LH" as const }
      : hit.object === right?.pickMesh || hit.object === right?.shellMesh
        ? { runtime: right, hemisphere: "RH" as const }
        : null;
  if (!match?.runtime) {
    return null;
  }

  const parcelId = pickFaceParcelId({
    intersection: hit,
    runtime: match.runtime,
    useSourceLookup: hit.object === match.runtime.pickMesh,
    previousParcelId:
      previousHover && previousHover.side === (match.hemisphere === "LH" ? "left" : "right")
        ? previousHover.parcelId
        : null,
  });
  const activationFraction = MathUtils.clamp(
    resolvedRegionLookup.get(`${match.hemisphere}:${parcelId}`)?.fraction ??
      computeParcelActivationFraction(match.runtime, parcelId),
    0,
    1,
  );
  const parcelCopy = getParcelCopy(guideData, parcelId, match.hemisphere);
  const resolvedRegion = resolvedRegionLookup.get(`${match.hemisphere}:${parcelId}`);

  return {
    hoveredParcel: {
      side: match.hemisphere === "LH" ? "left" : "right",
      parcelId,
    },
    info: {
      hemisphere: match.hemisphere,
      parcelName: parcelCopy.parcelName,
      systemLabel: resolvedRegion?.system_label ?? parcelCopy.systemLabel,
      roleLabel: resolvedRegion?.role_label ?? parcelCopy.roleLabel,
      roleDescription: resolvedRegion?.role_description ?? parcelCopy.roleDescription,
      activationFraction,
      activationLabel: describeActivationLevel(activationFraction),
      clientX: pointerClientX,
      clientY: pointerClientY,
    },
  };
}

function pickFaceParcelId({
  intersection,
  runtime,
  useSourceLookup,
  previousParcelId,
}: {
  intersection: Intersection<Mesh>;
  runtime: HemisphereRuntime;
  useSourceLookup: boolean;
  previousParcelId: number | null;
}) {
  const face = intersection.face;
  if (!face) {
    return 0;
  }

  const lookup = useSourceLookup
    ? runtime.sourceVertexToParcelIds ?? runtime.vertexToParcelIds
    : runtime.vertexToParcelIds;
  const candidates = [lookup[face.a] ?? 0, lookup[face.b] ?? 0, lookup[face.c] ?? 0].filter(
    (value) => value > 0,
  );
  if (!candidates.length) {
    return 0;
  }

  if (previousParcelId !== null && candidates.includes(previousParcelId)) {
    return previousParcelId;
  }

  const counts = new Map<number, number>();
  for (const candidate of candidates) {
    counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
  }

  let bestParcel = candidates[0];
  let bestCount = counts.get(bestParcel) ?? 0;
  let bestActivation = computeParcelActivationFraction(runtime, bestParcel);

  for (const [parcelId, count] of counts.entries()) {
    const activation = computeParcelActivationFraction(runtime, parcelId);
    if (
      count > bestCount ||
      (count === bestCount && activation > bestActivation)
    ) {
      bestParcel = parcelId;
      bestCount = count;
      bestActivation = activation;
    }
  }

  return bestParcel;
}

function computeParcelActivationFraction(runtime: HemisphereRuntime, parcelId: number) {
  if (parcelId <= 0) {
    return 0;
  }

  const indices = runtime.parcelVertexIndices.get(parcelId);
  if (!indices || indices.length === 0) {
    return 0;
  }

  let total = 0;
  for (let index = 0; index < indices.length; index += 1) {
    total += runtime.activationState[indices[index]];
  }

  return total / indices.length / Math.max(runtime.activationPeak, 1e-6);
}

function directionOffset(side: HemisphereId) {
  return side === "left" ? -0.45 : 0.45;
}

function disposeHemisphere(runtime: HemisphereRuntime | null) {
  if (!runtime) {
    return;
  }
  runtime.outlineMesh.geometry.dispose();
  runtime.shellMesh.geometry.dispose();
  runtime.pickMesh?.geometry.dispose();
  runtime.boundaryMesh?.geometry.dispose();
  (runtime.outlineMesh.material as MeshBasicMaterial).dispose();
  (runtime.shellMesh.material as MeshStandardMaterial).dispose();
  (runtime.innerMesh.material as MeshStandardMaterial).dispose();
  (runtime.pickMesh?.material as MeshBasicMaterial | undefined)?.dispose();
  (runtime.boundaryMesh?.material as LineBasicMaterial | undefined)?.dispose();
}
