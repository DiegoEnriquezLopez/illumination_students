/// <reference types="@webgpu/types" />

import "./style.css";
import shaderCode from "./shader.wgsl?raw";
import { Camera } from "./camera";
import { mat4, vec3 } from "./math";
import type { Mat4, Vec3 } from "./math";
import {
  gui,
  hexToRgb,
  initGUI,
  updateLightDisplay,
  updateSceneList,
  updateSelectionState,
  updateTextureState,
  type PrimitiveShape,
  type SceneShape,
  type TransformKey,
} from "./gui";
import { Mesh } from "webgl-obj-loader";

if (!navigator.gpu) throw new Error("WebGPU not supported");

const canvas = document.querySelector("#gfx-main") as HTMLCanvasElement;
const errorBox = document.createElement("div");
errorBox.style.position = "fixed";
errorBox.style.left = "50%";
errorBox.style.top = "16px";
errorBox.style.transform = "translateX(-50%)";
errorBox.style.zIndex = "9999";
errorBox.style.maxWidth = "720px";
errorBox.style.padding = "10px 14px";
errorBox.style.border = "1px solid rgba(255,120,120,0.55)";
errorBox.style.borderRadius = "10px";
errorBox.style.background = "rgba(48,10,16,0.94)";
errorBox.style.color = "#ffd9df";
errorBox.style.font = '12px/1.4 "Segoe UI", system-ui, sans-serif';
errorBox.style.whiteSpace = "pre-wrap";
errorBox.style.display = "none";
document.body.appendChild(errorBox);

function showError(message: string) {
  errorBox.textContent = message;
  errorBox.style.display = "block";
}

window.addEventListener("error", event => {
  showError(`Runtime error:\n${event.message}`);
});

window.addEventListener("unhandledrejection", event => {
  const reason = event.reason instanceof Error ? event.reason.message : String(event.reason);
  showError(`Unhandled promise rejection:\n${reason}`);
});

const adapter = await navigator.gpu.requestAdapter();
const device = await adapter!.requestDevice();
const context = canvas.getContext("webgpu")!;
const format = navigator.gpu.getPreferredCanvasFormat();

let isDragging = false;
let lastX = 0;
let lastY = 0;
let depthTexture: GPUTexture | null = null;
let normalTexture: GPUTexture | null = null;
let positionTexture: GPUTexture | null = null;
let lightingBindGroup: GPUBindGroup | null = null;

const camera = new Camera();
camera.yaw = -Math.PI / 2;
camera.pitch = 0.14;

const UNIFORM_SIZE = 288;
const shader = device.createShaderModule({ code: shaderCode });
const compilationInfo = await shader.getCompilationInfo();
const shaderErrors = compilationInfo.messages
  .filter(message => message.type === "error")
  .map(message => `Line ${message.lineNum}: ${message.message}`);

if (shaderErrors.length > 0) {
  showError(`Shader compilation failed:\n${shaderErrors.join("\n")}`);
}

const pipeline = device.createRenderPipeline({
  layout: "auto",
  vertex: {
    module: shader,
    entryPoint: "vs_main",
    buffers: [{
      arrayStride: 44,
      attributes: [
        { shaderLocation: 0, offset: 0, format: "float32x3" },
        { shaderLocation: 1, offset: 12, format: "float32x3" },
        { shaderLocation: 2, offset: 24, format: "float32x2" },
        { shaderLocation: 3, offset: 32, format: "float32x3" },
      ],
    }],
  },
  fragment: {
    module: shader,
    entryPoint: "fs_main",
    targets: [
      { format },
      { format: "rgba16float" },
      { format: "rgba16float" },
    ],
  },
  primitive: { topology: "triangle-list" },
  depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
});
const bindGroupLayout = pipeline.getBindGroupLayout(0);
const lightingUniformBuffer = device.createBuffer({
  size: 80,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
const lightingSampler = device.createSampler({
  magFilter: "nearest",
  minFilter: "nearest",
});
const lightingPipeline = device.createRenderPipeline({
  layout: "auto",
  vertex: {
    module: shader,
    entryPoint: "vs_fullscreen",
  },
  fragment: {
    module: shader,
    entryPoint: "fs_lighting",
    targets: [{ format }],
  },
  primitive: { topology: "triangle-list" },
});

function resize() {
  canvas.width = window.innerWidth * devicePixelRatio;
  canvas.height = window.innerHeight * devicePixelRatio;

  context.configure({ device, format, alphaMode: "premultiplied" });

  depthTexture?.destroy();
  depthTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: "depth24plus",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });

  normalTexture?.destroy();
  normalTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });

  positionTexture?.destroy();
  positionTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });

  lightingBindGroup = device.createBindGroup({
    layout: lightingPipeline.getBindGroupLayout(1),
    entries: [
      { binding: 0, resource: { buffer: lightingUniformBuffer } },
      { binding: 1, resource: lightingSampler },
      { binding: 2, resource: normalTexture.createView() },
      { binding: 3, resource: positionTexture.createView() },
    ],
  });
}
resize();
window.addEventListener("resize", () => {
  resize();
  fitCameraToScene();
});

canvas.addEventListener("mousedown", e => {
  isDragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
});
canvas.addEventListener("mouseup", () => { isDragging = false; });
canvas.addEventListener("mouseleave", () => { isDragging = false; });
canvas.addEventListener("mousemove", e => {
  if (!isDragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  const selected = getSelectedObject();

  if (selected) {
    selected.transform.ry += dx * 0.5;
    selected.transform.rx += dy * 0.5;
    syncGui();
  } else {
    camera.orbit(dx * 0.01, dy * 0.01);
  }

  lastX = e.clientX;
  lastY = e.clientY;
});
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const zoomFactor = e.deltaY > 0 ? 1.08 : 0.92;
  zoomCamera(zoomFactor);
}, { passive: false });

window.addEventListener("keydown", e => {
  if (e.key === "+" || e.key === "=") zoomCamera(0.92);
  if (e.key === "-" || e.key === "_") zoomCamera(1.08);
});

type Geometry = {
  vertexData: Float32Array;
  indexData?: Uint32Array;
  center: Vec3;
  radius: number;
};

type MeshShape = "beacon" | "teapot";
const MESH_BOUNDS: Record<MeshShape, { url: string; center: Vec3; radius: number }> = {
  beacon: { url: "/Beacon.obj", center: [125, 125, 125], radius: 125 },
  teapot: { url: "/Teapot.obj", center: [0.217, 1.575, 0], radius: Math.hypot(3.217, 1.575, 2.0) },
};

type GpuGeometry = {
  vertexBuffer: GPUBuffer;
  vertexCount: number;
  indexBuffer?: GPUBuffer;
  indexCount?: number;
  center: Vec3;
  radius: number;
};

type TransformState = Record<TransformKey, number>;

const DEFAULT_OBJECT_SCALE: Record<PrimitiveShape, number> = {
  sphere: 1.35,
  cube: 1.28,
};

const DEFAULT_OBJECT_Y: Record<PrimitiveShape, number> = {
  sphere: 0.05,
  cube: 0.05,
};

const DEFAULT_OBJECT_ROTATION: Record<PrimitiveShape, Pick<TransformState, "rx" | "ry" | "rz">> = {
  sphere: { rx: 0, ry: 0, rz: 0 },
  cube: { rx: 0, ry: 0, rz: 0 },
};

type SceneObject = {
  id: number;
  shape: SceneShape | "obj";
  label: string;
  geometry: GpuGeometry;
  transform: TransformState;
  uniformBuffer: GPUBuffer;
  bindGroup: GPUBindGroup;
  texture: GPUTexture;
  textureFileName: string;
  useTexture: boolean;
  ownsTexture: boolean;
};

const geometryCache = new Map<SceneShape, Promise<GpuGeometry>>();
const sceneObjects: SceneObject[] = [];
let nextObjectId = 1;
let selectedObjectId: number | null = null;
const objectTextureSampler = device.createSampler({
  magFilter: "linear",
  minFilter: "linear",
  addressModeU: "repeat",
  addressModeV: "repeat",
});

function createDefaultTexture() {
  const data = new Uint8Array([236, 234, 222, 255]);
  const texture = device.createTexture({
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });

  device.queue.writeTexture(
    { texture },
    data,
    { bytesPerRow: 4 },
    [1, 1],
  );

  return texture;
}

const defaultObjectTexture = createDefaultTexture();

function sphericalUV(position: Vec3, center: Vec3 = [0, 0, 0]): [number, number] {
  const dir = vec3.normalize([
    position[0] - center[0],
    position[1] - center[1],
    position[2] - center[2],
  ]);
  const u = 0.5 + Math.atan2(dir[2], dir[0]) / (2 * Math.PI);
  const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, dir[1]))) / Math.PI;
  return [u, v];
}

function generateCube(): Float32Array {
  const faces = [
    { n:[0,0,1], v:[[-1,-1,1,0,1],[1,-1,1,1,1],[1,1,1,1,0],[-1,-1,1,0,1],[1,1,1,1,0],[-1,1,1,0,0]] },
    { n:[0,0,-1],v:[[1,-1,-1,0,1],[-1,-1,-1,1,1],[-1,1,-1,1,0],[1,-1,-1,0,1],[-1,1,-1,1,0],[1,1,-1,0,0]] },
    { n:[-1,0,0],v:[[-1,-1,-1,0,1],[-1,-1,1,1,1],[-1,1,1,1,0],[-1,-1,-1,0,1],[-1,1,1,1,0],[-1,1,-1,0,0]] },
    { n:[1,0,0],v:[[1,-1,1,0,1],[1,-1,-1,1,1],[1,1,-1,1,0],[1,-1,1,0,1],[1,1,-1,1,0],[1,1,1,0,0]] },
    { n:[0,1,0],v:[[-1,1,1,0,1],[1,1,1,1,1],[1,1,-1,1,0],[-1,1,1,0,1],[1,1,-1,1,0],[-1,1,-1,0,0]] },
    { n:[0,-1,0],v:[[-1,-1,-1,0,1],[1,-1,-1,1,1],[1,-1,1,1,0],[-1,-1,-1,0,1],[1,-1,1,1,0],[-1,-1,1,0,0]] },
  ];
  const barycentrics: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const data: number[] = [];

  for (const f of faces) {
    for (let i = 0; i < f.v.length; i++) {
      const p = f.v[i];
      const [u, v] = sphericalUV([p[0], p[1], p[2]]);
      data.push(p[0], p[1], p[2], ...f.n, u, v, ...barycentrics[i % 3]);
    }
  }

  return new Float32Array(data);
}

function generateSphere(stacks: number, slices: number): Float32Array {
  const data: number[] = [];

  for (let i = 0; i < stacks; i++) {
    const phi1 = Math.PI * i / stacks;
    const phi2 = Math.PI * (i + 1) / stacks;

    for (let j = 0; j < slices; j++) {
      const t1 = 2 * Math.PI * j / slices;
      const t2 = 2 * Math.PI * (j + 1) / slices;

      const p1: Vec3 = [Math.sin(phi1) * Math.cos(t1), Math.cos(phi1), Math.sin(phi1) * Math.sin(t1)];
      const p2: Vec3 = [Math.sin(phi2) * Math.cos(t1), Math.cos(phi2), Math.sin(phi2) * Math.sin(t1)];
      const p3: Vec3 = [Math.sin(phi2) * Math.cos(t2), Math.cos(phi2), Math.sin(phi2) * Math.sin(t2)];
      const p4: Vec3 = [Math.sin(phi1) * Math.cos(t2), Math.cos(phi1), Math.sin(phi1) * Math.sin(t2)];

      const u1 = j / slices, u2 = (j + 1) / slices;
      const v1 = i / stacks, v2 = (i + 1) / stacks;
      const [su1, sv1] = sphericalUV(p1);
      const [su2, sv2] = sphericalUV(p2);
      const [su3, sv3] = sphericalUV(p3);
      const [su4, sv4] = sphericalUV(p4);

      let u = vec3.sub(p2, p1);
      let v = vec3.sub(p3, p1);
      let n = vec3.normalize(vec3.cross(u, v));
      data.push(...p1, ...n, su1, sv1, 1, 0, 0);
      data.push(...p2, ...n, su2, sv2, 0, 1, 0);
      data.push(...p3, ...n, su3, sv3, 0, 0, 1);

      u = vec3.sub(p3, p1);
      v = vec3.sub(p4, p1);
      n = vec3.normalize(vec3.cross(u, v));
      data.push(...p1, ...n, su1, sv1, 1, 0, 0);
      data.push(...p3, ...n, su3, sv3, 0, 1, 0);
      data.push(...p4, ...n, su4, sv4, 0, 0, 1);
    }
  }

  return new Float32Array(data);
}

function computeBoundingSphere(data: Float32Array, stride = 11) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < data.length; i += stride) {
    const x = data[i];
    const y = data[i + 1];
    const z = data[i + 2];
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }

  const center: Vec3 = [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5];
  let radius = 0;
  for (let i = 0; i < data.length; i += stride) {
    radius = Math.max(radius, Math.hypot(data[i] - center[0], data[i + 1] - center[1], data[i + 2] - center[2]));
  }
  return { center, radius };
}

function expandToBarycentricTriangles(positions: number[], normals: ArrayLike<number>, uvs: ArrayLike<number>, indices: ArrayLike<number>): Float32Array {
  const barycentrics: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const expanded = new Float32Array(indices.length * 11);

  for (let i = 0; i < indices.length; i++) {
    const vertexIndex = Number(indices[i]);
    const srcPos = vertexIndex * 3;
    const srcUv = vertexIndex * 2;
    const dst = i * 11;
    const bary = barycentrics[i % 3];

    expanded[dst] = positions[srcPos];
    expanded[dst + 1] = positions[srcPos + 1];
    expanded[dst + 2] = positions[srcPos + 2];
    expanded[dst + 3] = normals[srcPos] ?? 0;
    expanded[dst + 4] = normals[srcPos + 1] ?? 0;
    expanded[dst + 5] = normals[srcPos + 2] ?? 0;
    expanded[dst + 6] = uvs[srcUv] ?? 0;
    expanded[dst + 7] = uvs[srcUv + 1] ?? 0;
    expanded[dst + 8] = bary[0];
    expanded[dst + 9] = bary[1];
    expanded[dst + 10] = bary[2];
  }

  return expanded;
}

function buildIndexedVertexData(positions: number[], normals: ArrayLike<number>, uvs: ArrayLike<number>): Float32Array {
  const vertexCount = positions.length / 3;
  const vertexData = new Float32Array(vertexCount * 11);

  for (let i = 0; i < vertexCount; i++) {
    const srcPos = i * 3;
    const srcUv = i * 2;
    const dst = i * 11;

    vertexData[dst] = positions[srcPos];
    vertexData[dst + 1] = positions[srcPos + 1];
    vertexData[dst + 2] = positions[srcPos + 2];
    vertexData[dst + 3] = normals[srcPos] ?? 0;
    vertexData[dst + 4] = normals[srcPos + 1] ?? 0;
    vertexData[dst + 5] = normals[srcPos + 2] ?? 0;
    vertexData[dst + 6] = uvs[srcUv] ?? 0;
    vertexData[dst + 7] = uvs[srcUv + 1] ?? 0;
    vertexData[dst + 8] = 0;
    vertexData[dst + 9] = 0;
    vertexData[dst + 10] = 0;
  }

  return vertexData;
}

function computeSphericalUVs(positions: number[], center: Vec3): Float32Array {
  const vertexCount = positions.length / 3;
  const uvs = new Float32Array(vertexCount * 2);
  for (let i = 0; i < vertexCount; i++) {
    const [u, v] = sphericalUV([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], center);
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  return uvs;
}

function computeVertexNormalsFromFaces(positions: number[], indices: number[]): Float32Array {
  const normals = new Float32Array(positions.length);

  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;
    const p0: Vec3 = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const p1: Vec3 = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const p2: Vec3 = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    const faceNormal = vec3.normalize(vec3.cross(vec3.sub(p1, p0), vec3.sub(p2, p0)));

    normals[i0] += faceNormal[0]; normals[i0 + 1] += faceNormal[1]; normals[i0 + 2] += faceNormal[2];
    normals[i1] += faceNormal[0]; normals[i1 + 1] += faceNormal[1]; normals[i1 + 2] += faceNormal[2];
    normals[i2] += faceNormal[0]; normals[i2 + 1] += faceNormal[1]; normals[i2 + 2] += faceNormal[2];
  }

  for (let i = 0; i < normals.length; i += 3) {
    const n = vec3.normalize([normals[i], normals[i + 1], normals[i + 2]]);
    normals[i] = n[0]; normals[i + 1] = n[1]; normals[i + 2] = n[2];
  }

  return normals;
}

function createOBJGeometryFromMesh(name: string, mesh: Mesh): Geometry {
  const lowerName = name.toLowerCase();
  const bounds = lowerName.includes("beacon")
    ? MESH_BOUNDS.beacon
    : lowerName.includes("teapot")
      ? MESH_BOUNDS.teapot
      : null;

  const computedBounds = computeBoundingSphere(new Float32Array(mesh.vertices), 3);
  const center = bounds?.center ?? computedBounds.center;
  const radius = bounds?.radius ?? computedBounds.radius;
  const vertexNormals = computeVertexNormalsFromFaces(mesh.vertices, mesh.indices);
  const sphericalUvs = computeSphericalUVs(mesh.vertices, center);

  return {
    vertexData: buildIndexedVertexData(mesh.vertices, vertexNormals, sphericalUvs),
    indexData: new Uint32Array(mesh.indices),
    center,
    radius,
  };
}

async function loadOBJGeometry(shape: MeshShape): Promise<Geometry> {
  const bounds = MESH_BOUNDS[shape];
  const res = await fetch(bounds.url);
  const text = await res.text();
  const mesh = new Mesh(text);
  return createOBJGeometryFromMesh(shape, mesh);
}

function buildPrimitiveGeometry(shape: PrimitiveShape): Geometry {
  const vertexData = shape === "cube" ? generateCube() : generateSphere(64, 64);
  const { center, radius } = computeBoundingSphere(vertexData);
  return { vertexData, center, radius };
}

function uploadGeometry(geometry: Geometry): GpuGeometry {
  const vertexBuffer = device.createBuffer({
    size: geometry.vertexData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, geometry.vertexData);

  let indexBuffer: GPUBuffer | undefined;
  let indexCount: number | undefined;
  if (geometry.indexData) {
    indexBuffer = device.createBuffer({
      size: geometry.indexData.byteLength,
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, geometry.indexData);
    indexCount = geometry.indexData.length;
  }

  return {
    vertexBuffer,
    vertexCount: geometry.vertexData.length / 11,
    indexBuffer,
    indexCount,
    center: geometry.center,
    radius: geometry.radius,
  };
}

async function getGeometry(shape: SceneShape): Promise<GpuGeometry> {
  let promise = geometryCache.get(shape);
  if (!promise) {
    promise = (async () => uploadGeometry(shape === "cube" || shape === "sphere" ? buildPrimitiveGeometry(shape) : await loadOBJGeometry(shape)))();
    geometryCache.set(shape, promise);
  }
  return promise;
}

function createObjectResources() {
  const uniformBuffer = device.createBuffer({
    size: UNIFORM_SIZE,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindGroup = device.createBindGroup({
    layout: bindGroupLayout,
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: objectTextureSampler },
      { binding: 2, resource: defaultObjectTexture.createView() },
    ],
  });
  return { uniformBuffer, bindGroup };
}

function rebuildObjectBindGroup(object: SceneObject) {
  object.bindGroup = device.createBindGroup({
    layout: bindGroupLayout,
    entries: [
      { binding: 0, resource: { buffer: object.uniformBuffer } },
      { binding: 1, resource: objectTextureSampler },
      { binding: 2, resource: object.texture.createView() },
    ],
  });
}

function makeLabel(shape: SceneShape) {
  return `${nextObjectId}. ${shape.charAt(0).toUpperCase()}${shape.slice(1)}`;
}

function makeCustomLabel(name: string) {
  return `${nextObjectId}. ${name.replace(/\.obj$/i, "")}`;
}

function nextSpawnPosition(): Vec3 {
  if (sceneObjects.length === 0) return [0, 0, 0];

  let maxRight = -Infinity;
  for (const object of sceneObjects) {
    const scale = Math.max(Math.abs(object.transform.sx), Math.abs(object.transform.sy), Math.abs(object.transform.sz));
    const rightEdge = object.transform.tx + object.geometry.radius * scale;
    maxRight = Math.max(maxRight, rightEdge);
  }

  return [maxRight + 1.75, 0, 0];
}

function defaultTransform(position: Vec3, shape?: SceneShape | "obj"): TransformState {
  const primitiveScale = shape === "sphere" || shape === "cube" ? DEFAULT_OBJECT_SCALE[shape] : 1;
  const primitiveY = shape === "sphere" || shape === "cube" ? DEFAULT_OBJECT_Y[shape] : position[1];
  const primitiveRotation = shape === "sphere" || shape === "cube"
    ? DEFAULT_OBJECT_ROTATION[shape]
    : { rx: 0, ry: 0, rz: 0 };
  return {
    tx: position[0],
    ty: primitiveY,
    tz: position[2],
    rx: primitiveRotation.rx,
    ry: primitiveRotation.ry,
    rz: primitiveRotation.rz,
    sx: primitiveScale,
    sy: primitiveScale,
    sz: primitiveScale,
  };
}

async function addObject(shape: SceneShape, transform?: Partial<TransformState>, select = true) {
  const geometry = await getGeometry(shape);
  const spawn = nextSpawnPosition();
  const object: SceneObject = {
    id: nextObjectId,
    shape,
    label: makeLabel(shape),
    geometry,
    transform: { ...defaultTransform(spawn, shape), ...transform },
    ...createObjectResources(),
    texture: defaultObjectTexture,
    textureFileName: "Default",
    useTexture: false,
    ownsTexture: false,
  };
  rebuildObjectBindGroup(object);
  nextObjectId += 1;
  sceneObjects.push(object);
  if (select) {
    selectObject(object.id);
  } else {
    fitCameraToScene();
    syncGui();
  }
}

async function addObjFile(file: File) {
  const text = await file.text();
  const geometry = uploadGeometry(createOBJGeometryFromMesh(file.name, new Mesh(text)));
  const spawn = nextSpawnPosition();
  const object: SceneObject = {
    id: nextObjectId,
    shape: "obj",
    label: makeCustomLabel(file.name),
    geometry,
    transform: { ...defaultTransform(spawn, "obj") },
    ...createObjectResources(),
    texture: defaultObjectTexture,
    textureFileName: "Default",
    useTexture: false,
    ownsTexture: false,
  };
  rebuildObjectBindGroup(object);
  nextObjectId += 1;
  sceneObjects.push(object);
  selectObject(object.id);
}

function removeSelectedObject() {
  if (selectedObjectId === null) return;
  const index = sceneObjects.findIndex(object => object.id === selectedObjectId);
  if (index < 0) return;
  const [removed] = sceneObjects.splice(index, 1);
  removed.uniformBuffer.destroy();
  if (removed.ownsTexture) removed.texture.destroy();
  selectedObjectId = null;
  fitCameraToScene();
  syncGui();
}

function getSelectedObject() {
  return sceneObjects.find(object => object.id === selectedObjectId) ?? null;
}

function buildModelMatrix(object: SceneObject): Mat4 {
  let model = mat4.translation(object.transform.tx, object.transform.ty, object.transform.tz);
  model = mat4.rotateX(model, object.transform.rx * Math.PI / 180);
  model = mat4.rotateY(model, object.transform.ry * Math.PI / 180);
  model = mat4.rotateZ(model, object.transform.rz * Math.PI / 180);
  model = mat4.multiply(model, mat4.scaling(object.transform.sx, object.transform.sy, object.transform.sz));
  model = mat4.multiply(model, mat4.translation(-object.geometry.center[0], -object.geometry.center[1], -object.geometry.center[2]));
  return model;
}

function getSceneBounds() {
  if (sceneObjects.length === 0) {
    return { center: [0, 0, 0] as Vec3, radius: 2 };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const object of sceneObjects) {
    const scale = Math.max(Math.abs(object.transform.sx), Math.abs(object.transform.sy), Math.abs(object.transform.sz));
    const radius = object.geometry.radius * scale;
    const cx = object.transform.tx;
    const cy = object.transform.ty;
    const cz = object.transform.tz;

    minX = Math.min(minX, cx - radius);
    minY = Math.min(minY, cy - radius);
    minZ = Math.min(minZ, cz - radius);
    maxX = Math.max(maxX, cx + radius);
    maxY = Math.max(maxY, cy + radius);
    maxZ = Math.max(maxZ, cz + radius);
  }

  const center: Vec3 = [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5];
  const radius = Math.hypot(maxX - center[0], maxY - center[1], maxZ - center[2]);
  return { center, radius: Math.max(radius, 1) };
}

function fitCameraToScene() {
  const { center, radius } = getSceneBounds();
  const verticalFov = (60 * Math.PI) / 180;
  const aspect = canvas.width / Math.max(canvas.height, 1);
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
  const limitingFov = Math.min(verticalFov, horizontalFov);
  const distance = radius / Math.sin(limitingFov / 2);

  camera.setOrbitTarget(center);
  camera.setOrbitDistance(distance * 1.15);
}

function fitCameraToObject(object: SceneObject) {
  const center: Vec3 = [object.transform.tx, object.transform.ty, object.transform.tz];

  camera.setOrbitTarget(center);
}

function getZoomLimits() {
  const { radius } = getSceneBounds();
  return {
    min: Math.max(radius * 1.15, 0.5),
    max: Math.max(radius * 8.0, 20),
  };
}

function zoomCamera(scale: number) {
  const limits = getZoomLimits();
  const nextDistance = Math.min(limits.max, Math.max(limits.min, camera.distance * scale));
  camera.setOrbitDistance(nextDistance);
}

function setStartupView() {
  camera.yaw = -Math.PI / 2;
  camera.pitch = -0.28;
  camera.setOrbitTarget([0, 0.28, 0]);
  camera.setOrbitDistance(8.6);
}

function syncGui() {
  updateSceneList(
    sceneObjects.map(object => ({ id: object.id, label: object.label, active: object.id === selectedObjectId })),
    id => {
      selectObject(id);
    },
  );

  const selected = getSelectedObject();
  updateSelectionState(selected ? {
    title: `SELECTED -- ${selected.label.toUpperCase()}`,
    values: { ...selected.transform },
  } : null);
  updateTextureState(selected ? {
    fileName: selected.textureFileName,
    useTexture: selected.useTexture,
  } : null);
}

function selectObject(id: number | null) {
  selectedObjectId = id;
  const selected = getSelectedObject();
  if (selected) {
    fitCameraToObject(selected);
  } else {
    fitCameraToScene();
  }
  syncGui();
}

initGUI({
  onAddShape: shape => { void addObject(shape); },
  onAddObjFile: file => {
    void addObjFile(file).catch(error => {
      showError(`OBJ load failed:\n${error instanceof Error ? error.message : String(error)}`);
    });
  },
  onSelectSceneItem: id => {
    selectObject(id);
  },
  onDeselect: () => {
    selectObject(null);
  },
  onRemoveSelected: () => {
    removeSelectedObject();
  },
  onTransformChange: (key, value) => {
    const selected = getSelectedObject();
    if (!selected) return;
    selected.transform[key] = value;
    if (key === "tx" || key === "ty" || key === "tz" || key === "sx" || key === "sy" || key === "sz") {
      fitCameraToScene();
    }
  },
  onTextureUpload: file => {
    const selected = getSelectedObject();
    if (!selected) return;
    void (async () => {
      const bitmap = await createImageBitmap(file, { colorSpaceConversion: "none" });
      const texture = device.createTexture({
        size: [bitmap.width, bitmap.height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source: bitmap }, { texture }, [bitmap.width, bitmap.height]);
      if (selected.ownsTexture) selected.texture.destroy();
      selected.texture = texture;
      selected.textureFileName = file.name;
      selected.useTexture = true;
      selected.ownsTexture = true;
      rebuildObjectBindGroup(selected);
      syncGui();
    })().catch(error => showError(`Texture upload failed:\n${error instanceof Error ? error.message : String(error)}`));
  },
  onToggleUseTexture: value => {
    const selected = getSelectedObject();
    if (!selected) return;
    selected.useTexture = value;
    syncGui();
  },
});

await addObject("sphere", { tx: -2.5, ty: 0.05, tz: 0, sx: 1.35, sy: 1.35, sz: 1.35 }, false);
await addObject("cube", { tx: 2.5, ty: 0.05, tz: 0, rx: 0, ry: 0, rz: 0, sx: 1.28, sy: 1.28, sz: 1.28 }, false);
selectedObjectId = null;
syncGui();
setStartupView();

const startTime = performance.now();

function writeObjectUniforms(object: SceneObject, proj: Mat4, view: Mat4, time: number) {
  const model = buildModelMatrix(object);
  const normM = mat4.normalMatrix(model);
  const mvp = mat4.multiply(mat4.multiply(proj, view), model);
  const uArrayBuf = new ArrayBuffer(UNIFORM_SIZE);
  const uData = new Float32Array(uArrayBuf);
  const uData32 = new Uint32Array(uArrayBuf);

  const lx = camera.position[0];
  const ly = camera.position[1] + 2.0;
  const lz = camera.position[2];

  const [or, og, ob] = hexToRgb(gui.objectColor);
  const [lr, lg, lb] = hexToRgb(gui.lightColor);

  uData.set(mvp, 0);
  uData.set(model, 16);
  uData.set(normM, 32);
  uData[48] = lx; uData[49] = ly; uData[50] = lz;
  uData[52] = lr; uData[53] = lg; uData[54] = lb;
  uData[56] = gui.ambient; uData[57] = gui.diffuse; uData[58] = gui.specular; uData[59] = gui.shininess;
  uData[60] = camera.position[0]; uData[61] = camera.position[1]; uData[62] = camera.position[2];
  uData32[63] = gui.modelId;
  uData[64] = or; uData[65] = og; uData[66] = ob;
  uData[67] = time;
  uData[68] = gui.wireframe ? 1 : 0;
  uData32[69] = object.useTexture ? 1 : 0;

  device.queue.writeBuffer(object.uniformBuffer, 0, uArrayBuf);
}

function writeLightingUniforms() {
  const data = new ArrayBuffer(80);
  const f32 = new Float32Array(data);
  const u32 = new Uint32Array(data);
  const [or, og, ob] = hexToRgb(gui.objectColor);
  const [lr, lg, lb] = hexToRgb(gui.lightColor);

  f32[0] = camera.position[0];
  f32[1] = camera.position[1];
  f32[2] = camera.position[2];
  u32[3] = gui.modelId;
  f32[4] = camera.position[0];
  f32[5] = camera.position[1] + 2.0;
  f32[6] = camera.position[2];
  f32[8] = lr;
  f32[9] = lg;
  f32[10] = lb;
  f32[12] = gui.ambient;
  f32[13] = gui.diffuse;
  f32[14] = gui.specular;
  f32[15] = gui.shininess;
  f32[16] = or;
  f32[17] = og;
  f32[18] = ob;

  device.queue.writeBuffer(lightingUniformBuffer, 0, data);
}

function frame(now: number) {
  const t = (now - startTime) / 1000;
  if (gui.autoRotLight) updateLightDisplay(Math.cos(t) * 4, Math.sin(t) * 4);

  const sceneBounds = getSceneBounds();
  const aspect = canvas.width / Math.max(canvas.height, 1);
  const verticalFov = (60 * Math.PI) / 180;
  const near = Math.max(0.01, camera.distance - sceneBounds.radius * 1.8);
  const far = camera.distance + sceneBounds.radius * 1.8;
  const proj = mat4.perspective(verticalFov, aspect, near, far);
  const view = camera.getViewMatrix();

  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      clearValue: { r: 0.08, g: 0.08, b: 0.12, a: 1 },
      loadOp: "clear",
      storeOp: "store",
    }, {
      view: normalTexture!.createView(),
      clearValue: { r: 0, g: 0, b: 0, a: 0 },
      loadOp: "clear",
      storeOp: "store",
    }, {
      view: positionTexture!.createView(),
      clearValue: { r: 0, g: 0, b: 0, a: 0 },
      loadOp: "clear",
      storeOp: "store",
    }],
    depthStencilAttachment: {
      view: depthTexture!.createView(),
      depthClearValue: 1,
      depthLoadOp: "clear",
      depthStoreOp: "store",
    },
  });

  pass.setPipeline(pipeline);
  for (const object of sceneObjects) {
    writeObjectUniforms(object, proj, view, t);
    pass.setBindGroup(0, object.bindGroup);
    pass.setVertexBuffer(0, object.geometry.vertexBuffer);
    if (object.geometry.indexBuffer && object.geometry.indexCount) {
      pass.setIndexBuffer(object.geometry.indexBuffer, "uint32");
      pass.drawIndexed(object.geometry.indexCount);
    } else {
      pass.draw(object.geometry.vertexCount);
    }
  }
  pass.end();

  if (gui.modelId === 2) {
    writeLightingUniforms();
    const lightingPass = encoder.beginRenderPass({
      colorAttachments: [{
        view: context.getCurrentTexture().createView(),
        clearValue: { r: 0.08, g: 0.08, b: 0.12, a: 1 },
        loadOp: "clear",
        storeOp: "store",
      }],
    });
    lightingPass.setPipeline(lightingPipeline);
    lightingPass.setBindGroup(1, lightingBindGroup!);
    lightingPass.draw(3);
    lightingPass.end();
  }

  device.queue.submit([encoder.finish()]);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

