"use client";

import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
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
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { LoopSubdivision } from "three-subdivide";

import lookupJson from "@/data/fsaverage5-vertex-lookup.json";
import type { FrameEvent } from "@/lib/schemas";
import type { AnalysisPhase } from "@/lib/store";

type BrainSceneProps = {
  phase: AnalysisPhase;
  frame: FrameEvent | null;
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
  outlineMesh: Mesh;
  shellMesh: Mesh;
  overlayMesh: Mesh;
  overlayColors: Float32Array;
  faceToSamples: Uint16Array;
  faceRegions: Uint8Array;
  faceCount: number;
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

const SAMPLE_REGION_LOOKUP = buildSampleRegionLookup(
  vertexLookup.pointsPerHemisphere,
  vertexLookup.regionCounts,
);

const LEFT_VERTEX_TO_SAMPLE = Uint16Array.from(vertexLookup.left.vertexToSample);
const RIGHT_VERTEX_TO_SAMPLE = Uint16Array.from(vertexLookup.right.vertexToSample);

const NEUTRAL = new Color("#ffffff");
const PALE = new Color("#fffce9");
const YELLOW = new Color("#fff45d");
const ORANGE = new Color("#ff9529");
const RED = new Color("#ff4d16");

export default function BrainScene({ phase, frame }: BrainSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  const frameRef = useRef(frame);

  useEffect(() => {
    phaseRef.current = phase;
    frameRef.current = frame;
  }, [phase, frame]);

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
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0xffffff, 0);
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(
      25,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100,
    );
    camera.position.set(0, 0.06, 6.35);

    scene.add(new AmbientLight(0xffffff, 1.45));
    scene.add(new HemisphereLight(0xffffff, 0xe5ecf3, 1));

    const keyLight = new DirectionalLight(0xffffff, 1.6);
    keyLight.position.set(2.7, 3.4, 5.2);
    scene.add(keyLight);

    const fillLight = new DirectionalLight(0xcad7e5, 0.95);
    fillLight.position.set(-3.1, 1.6, 4.4);
    scene.add(fillLight);

    const rimLight = new DirectionalLight(0xf3d6bf, 0.5);
    rimLight.position.set(0.5, -2.2, 3.2);
    scene.add(rimLight);

    const root = new Group();
    root.scale.setScalar(0.01);
    root.position.set(0, -0.02, 0);
    root.rotation.x = 0.06;
    const spinGroup = new Group();
    root.add(spinGroup);
    scene.add(root);

    const scratchColor = new Color();
    const loader = new GLTFLoader();
    const runtime = {
      left: null as HemisphereRuntime | null,
      right: null as HemisphereRuntime | null,
      fitScale: 1,
    };

    let rafId = 0;
    let disposed = false;
    const clock = new Clock();
    const size = new Vector3();
    const center = new Vector3();

    const onResize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    Promise.all([
      loader.loadAsync(MODEL_URLS.left),
      loader.loadAsync(MODEL_URLS.right),
      loader.loadAsync(MODEL_URLS.leftInflated),
      loader.loadAsync(MODEL_URLS.rightInflated),
    ])
      .then(([leftPial, rightPial, leftInflated, rightInflated]) => {
        if (disposed) {
          return;
        }

        runtime.left = createHemisphereRuntime(
          "left",
          leftPial.scene,
          leftInflated.scene,
          LEFT_VERTEX_TO_SAMPLE,
        );
        runtime.right = createHemisphereRuntime(
          "right",
          rightPial.scene,
          rightInflated.scene,
          RIGHT_VERTEX_TO_SAMPLE,
        );

        spinGroup.add(runtime.left.group);
        spinGroup.add(runtime.right.group);

        const leftBox = getMeshBounds(runtime.left.shellMesh, size, center);
        const rightBox = getMeshBounds(runtime.right.shellMesh, new Vector3(), new Vector3());
        const width = leftBox.width + rightBox.width;
        const height = Math.max(leftBox.height, rightBox.height);
        runtime.fitScale = 2.95 / Math.max(width, height, 1);
        root.scale.setScalar(runtime.fitScale * phaseScaleFor(phaseRef.current));
        root.position.x = phaseRef.current === "complete" ? -1.72 : 0;
      })
      .catch((error) => {
        console.error("Failed to load TRIBE v2 brain assets.", error);
      });

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();
      const currentPhase = phaseRef.current;
      const currentFrame = frameRef.current;
      const phaseScale = phaseScaleFor(currentPhase);

      root.position.x = MathUtils.lerp(
        root.position.x,
        currentPhase === "complete" ? -1.72 : 0,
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
      root.rotation.z = MathUtils.lerp(
        root.rotation.z,
        Math.sin(elapsed * 0.16) * 0.018,
        0.04,
      );
      root.rotation.x = MathUtils.lerp(
        root.rotation.x,
        currentPhase === "streaming" ? 0.08 : 0.06,
        0.05,
      );
      spinGroup.rotation.y += currentPhase === "streaming" ? 0.0044 : 0.0019;

      if (runtime.left) {
        updateHemisphere(
          runtime.left,
          "left",
          currentPhase,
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
      renderer.dispose();
      container.removeChild(renderer.domElement);
      disposeHemisphere(runtime.left);
      disposeHemisphere(runtime.right);
    };
  }, []);

  return <div ref={containerRef} className="pointer-events-none absolute inset-0 h-full w-full" />;
}

function createHemisphereRuntime(
  side: HemisphereId,
  pialScene: Group,
  inflatedScene: Group,
  vertexToSample: Uint16Array,
): HemisphereRuntime {
  const pialMesh = extractPrimaryMesh(pialScene);
  const inflatedMesh = extractPrimaryMesh(inflatedScene);

  const shellSource = LoopSubdivision.modify(pialMesh.geometry.clone(), 2, SUBDIVISION_PARAMS);
  const shellInflatedSource = LoopSubdivision.modify(
    inflatedMesh.geometry.clone(),
    2,
    SUBDIVISION_PARAMS,
  );
  shellSource.computeVertexNormals();
  shellInflatedSource.computeVertexNormals();

  const shellInflatedPositions = Float32Array.from(
    (shellInflatedSource.getAttribute("position").array as ArrayLike<number>),
  );
  const shellGeometry = shellSource.clone();
  shellGeometry.morphAttributes.position = [new BufferAttribute(shellInflatedPositions, 3)];
  shellGeometry.computeVertexNormals();

  const outlineGeometry = shellSource.clone();
  outlineGeometry.morphAttributes.position = [new BufferAttribute(shellInflatedPositions, 3)];

  const overlayBase = ensureNonIndexed(pialMesh.geometry.clone());
  const overlayInflated = ensureNonIndexed(inflatedMesh.geometry.clone());
  const overlayInflatedPositions = Float32Array.from(
    (overlayInflated.getAttribute("position").array as ArrayLike<number>),
  );
  const overlayGeometry = overlayBase.clone();
  overlayGeometry.morphAttributes.position = [new BufferAttribute(overlayInflatedPositions, 3)];

  const faceLookup = buildFaceLookups(pialMesh.geometry, vertexToSample);
  const overlayColors = new Float32Array(
    (overlayGeometry.getAttribute("position").count ?? faceLookup.faceCount * 3) * 3,
  );
  overlayGeometry.setAttribute("color", new BufferAttribute(overlayColors, 3));

  const outlineMaterial = new MeshBasicMaterial({
    color: side === "left" ? 0x93a2b3 : 0x98a5b4,
    transparent: true,
    opacity: 0.14,
    side: BackSide,
    depthWrite: false,
  });

  const shellMaterial = new MeshPhysicalMaterial({
    color: side === "left" ? 0xf2f4f6 : 0xf4f6f8,
    emissive: side === "left" ? 0xe7ecef : 0xe9edf1,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.28,
    transmission: 0,
    transparent: false,
    side: DoubleSide,
  });

  const overlayMaterial = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    side: DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const outlineMesh = new Mesh(outlineGeometry, outlineMaterial);
  outlineMesh.scale.setScalar(1.006);
  outlineMesh.morphTargetInfluences = [0];

  const shellMesh = new Mesh(shellGeometry, shellMaterial);
  shellMesh.morphTargetInfluences = [0];

  const overlayMesh = new Mesh(overlayGeometry, overlayMaterial);
  overlayMesh.morphTargetInfluences = [0];
  overlayMesh.scale.setScalar(1.002);

  const group = new Group();
  group.add(outlineMesh);
  group.add(shellMesh);
  group.add(overlayMesh);

  return {
    group,
    outlineMesh,
    shellMesh,
    overlayMesh,
    overlayColors,
    faceToSamples: faceLookup.faceToSamples,
    faceRegions: faceLookup.faceRegions,
    faceCount: faceLookup.faceCount,
  };
}

function updateHemisphere(
  runtime: HemisphereRuntime,
  side: HemisphereId,
  phase: AnalysisPhase,
  activations: number[] | null,
  elapsed: number,
  scratchColor: Color,
) {
  const outlineMaterial = runtime.outlineMesh.material as MeshBasicMaterial;
  const shellMaterial = runtime.shellMesh.material as MeshPhysicalMaterial;
  const overlayMaterial = runtime.overlayMesh.material as MeshBasicMaterial;
  const overlayColorAttribute = runtime.overlayMesh.geometry.getAttribute("color") as BufferAttribute;

  const morphTarget = getMorphTarget(phase);
  const spread = getHemisphereSpread(side, phase);
  runtime.group.position.x = MathUtils.lerp(runtime.group.position.x, spread, 0.08);

  const outlineInfluence = runtime.outlineMesh.morphTargetInfluences;
  if (outlineInfluence) {
    outlineInfluence[0] = MathUtils.lerp(outlineInfluence[0] ?? 0, morphTarget, 0.08);
  }
  const shellInfluence = runtime.shellMesh.morphTargetInfluences;
  if (shellInfluence) {
    shellInfluence[0] = MathUtils.lerp(shellInfluence[0] ?? 0, morphTarget, 0.08);
  }
  const overlayInfluence = runtime.overlayMesh.morphTargetInfluences;
  if (overlayInfluence) {
    overlayInfluence[0] = MathUtils.lerp(overlayInfluence[0] ?? 0, morphTarget, 0.08);
  }

  outlineMaterial.opacity =
    phase === "complete" ? 0.11 : phase === "streaming" ? 0.09 : 0.07;
  shellMaterial.emissiveIntensity =
    phase === "streaming" ? 0.12 : phase === "complete" ? 0.08 : 0.06;
  overlayMaterial.opacity =
    phase === "streaming" ? 0.92 : phase === "complete" ? 0.84 : phase === "preparing" ? 0.22 : 0.1;

  const colors = runtime.overlayColors;
  for (let faceIndex = 0; faceIndex < runtime.faceCount; faceIndex += 1) {
    const lookupBase = faceIndex * 3;
    const sampleA = runtime.faceToSamples[lookupBase];
    const sampleB = runtime.faceToSamples[lookupBase + 1];
    const sampleC = runtime.faceToSamples[lookupBase + 2];
    const regionIndex = runtime.faceRegions[faceIndex];

    const streamed = activations
      ? (activations[sampleA] + activations[sampleB] + activations[sampleC]) / 3
      : 0;
    const focused = Math.pow(Math.max((streamed - 0.18) / 0.82, 0), 1.35);
    const idle = 0.014 + 0.018 * ((Math.sin(elapsed * 0.84 + faceIndex * 0.017) + 1) * 0.5);
    const sweep =
      phase === "preparing"
        ? 0.1 * ((Math.sin(elapsed * 4.6 + regionIndex * 0.6 + faceIndex * 0.005) + 1) * 0.5)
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
      scratchColor.lerpColors(PALE, YELLOW, (intensity - 0.08) / 0.2);
    } else if (intensity < 0.62) {
      scratchColor.lerpColors(YELLOW, ORANGE, (intensity - 0.28) / 0.34);
    } else {
      scratchColor.lerpColors(ORANGE, RED, Math.min((intensity - 0.62) / 0.38, 1));
    }

    const colorBase = faceIndex * 9;
    for (let vertexOffset = 0; vertexOffset < 3; vertexOffset += 1) {
      const target = colorBase + vertexOffset * 3;
      colors[target] = scratchColor.r;
      colors[target + 1] = scratchColor.g;
      colors[target + 2] = scratchColor.b;
    }
  }

  overlayColorAttribute.needsUpdate = true;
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

function ensureNonIndexed(geometry: BufferGeometry) {
  return geometry.index ? geometry.toNonIndexed() : geometry;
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

function buildFaceLookups(geometry: BufferGeometry, vertexToSample: Uint16Array) {
  const index = geometry.getIndex();
  const vertexCount = geometry.getAttribute("position").count;
  const faceCount = index ? index.count / 3 : vertexCount / 3;
  const faceToSamples = new Uint16Array(faceCount * 3);
  const faceRegions = new Uint8Array(faceCount);

  for (let faceIndex = 0; faceIndex < faceCount; faceIndex += 1) {
    const lookupBase = faceIndex * 3;
    const vertexA = index ? index.getX(lookupBase) : lookupBase;
    const vertexB = index ? index.getX(lookupBase + 1) : lookupBase + 1;
    const vertexC = index ? index.getX(lookupBase + 2) : lookupBase + 2;

    const sampleA = vertexToSample[vertexA];
    const sampleB = vertexToSample[vertexB];
    const sampleC = vertexToSample[vertexC];

    faceToSamples[lookupBase] = sampleA;
    faceToSamples[lookupBase + 1] = sampleB;
    faceToSamples[lookupBase + 2] = sampleC;
    faceRegions[faceIndex] = Math.round(
      (SAMPLE_REGION_LOOKUP[sampleA] +
        SAMPLE_REGION_LOOKUP[sampleB] +
        SAMPLE_REGION_LOOKUP[sampleC]) /
        3,
    );
  }

  return { faceToSamples, faceRegions, faceCount };
}

function getMorphTarget(phase: AnalysisPhase) {
  if (phase === "streaming") {
    return 0.62;
  }
  if (phase === "complete") {
    return 0.18;
  }
  if (phase === "preparing") {
    return 0.1;
  }
  if (phase === "connecting") {
    return 0.06;
  }
  return 0;
}

function getHemisphereSpread(side: HemisphereId, phase: AnalysisPhase) {
  const direction = side === "left" ? -1 : 1;
  const spread =
    phase === "streaming" ? 0.12 : phase === "complete" ? 0.08 : phase === "preparing" ? 0.03 : 0;
  return direction * spread;
}

function phaseScaleFor(phase: AnalysisPhase) {
  if (phase === "complete") {
    return 0.8;
  }
  if (phase === "streaming") {
    return 1.02;
  }
  return 1.16;
}

function getMeshBounds(mesh: Mesh, sizeTarget: Vector3, centerTarget: Vector3) {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box) {
    return { width: 1, height: 1 };
  }
  box.getSize(sizeTarget);
  box.getCenter(centerTarget);
  return { width: sizeTarget.x, height: sizeTarget.y };
}

function disposeHemisphere(runtime: HemisphereRuntime | null) {
  if (!runtime) {
    return;
  }
  runtime.outlineMesh.geometry.dispose();
  runtime.shellMesh.geometry.dispose();
  runtime.overlayMesh.geometry.dispose();
  (runtime.outlineMesh.material as MeshBasicMaterial).dispose();
  (runtime.shellMesh.material as MeshPhysicalMaterial).dispose();
  (runtime.overlayMesh.material as MeshBasicMaterial).dispose();
}
