// shader.wgsl
// The uniform struct and vertex pipeline are already wired up for you.
// model_id values:
//   0 = Flat implemented
//   1 = Gouraud TODO
//   2 = Phong TODO
//   3 = Blinn-Phong TODO
//
// Useful WGSL built-ins:
//   normalize(v) - returns unit vector
//   dot(a, b) - scalar dot product
//   reflect(I, N) - reflects incident vector I around normal N
//   max(a, b) - component-wise max
//   pow(base, exp) - power function
//   dpdx(v), dpdy(v) - screen-space partial derivatives (fragment stage only)
//   cross(a, b) - cross product

struct Uniforms {
  mvp        : mat4x4<f32>,
  model      : mat4x4<f32>,
  normalMat  : mat4x4<f32>,

  lightPos   : vec3<f32>,
  _p0        : f32,

  lightColor : vec3<f32>,
  _p1        : f32,

  ambient    : f32,
  diffuse    : f32,
  specular   : f32,
  shininess  : f32,

  camPos     : vec3<f32>,
  model_id   : u32,

  objectColor : vec3<f32>,
  time        : f32,

  wireframeMode : f32,
  useTexture    : u32,
  _pad3         : f32,
  _pad4         : f32,
};

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var objectSampler : sampler;
@group(0) @binding(2) var objectTexture : texture_2d<f32>;

struct VSIn {
  @location(0) position : vec3<f32>,
  @location(1) normal   : vec3<f32>,
  @location(2) uv       : vec2<f32>,
  @location(3) bary     : vec3<f32>,
};

struct VSOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) worldPos      : vec3<f32>,
  @location(1) worldNormal   : vec3<f32>,
  @location(2) uv            : vec2<f32>,
  @location(3) bary          : vec3<f32>,
  @location(4) depthValue    : f32,
};

struct FSOut {
  @location(0) color        : vec4<f32>,
  @location(1) normalBuffer : vec4<f32>,
  @location(2) positionBuffer : vec4<f32>,
};

struct LightingUniforms {
  camPos      : vec3<f32>,
  model_id    : u32,
  lightPos    : vec3<f32>,
  _p0         : f32,
  lightColor  : vec3<f32>,
  _p1         : f32,
  ambient     : f32,
  diffuse     : f32,
  specular    : f32,
  shininess   : f32,
  objectColor : vec3<f32>,
  _p2         : f32,
};

struct FullscreenOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) uv            : vec2<f32>,
};

@group(1) @binding(0) var<uniform> lightU : LightingUniforms;
@group(1) @binding(1) var lightSampler : sampler;
@group(1) @binding(2) var normalTex : texture_2d<f32>;
@group(1) @binding(3) var positionTex : texture_2d<f32>;

fn flatShading(fragWorldPos: vec3<f32>) -> vec3<f32> {
  let dx = dpdx(fragWorldPos);
  let dy = dpdy(fragWorldPos);
  let faceN = normalize(cross(dx, dy));
  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos - fragWorldPos);
  let ambientC = u.ambient * u.lightColor;
  let NdotL = max(dot(faceN, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if (NdotL > 0.0) {
    let R = reflect(-L, faceN);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn gouraudLighting(N: vec3<f32>, vertWorldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - vertWorldPos);
  let V = normalize(u.camPos - vertWorldPos);
  let ambientC = u.ambient * u.lightColor;
  let NdotL = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if (NdotL > 0.0) {
    let R = reflect(-L, N);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn phongLighting(N: vec3<f32>, fragWorldPos: vec3<f32>) -> vec3<f32> {
  return phongBaseColor(N, fragWorldPos, u.objectColor);
}

fn phongBaseColor(N: vec3<f32>, fragWorldPos: vec3<f32>, baseColor: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos - fragWorldPos);
  let ambientC = u.ambient * u.lightColor;
  let NdotL = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if (NdotL > 0.0) {
    let R = reflect(-L, N);
    let RdotV = max(dot(R, V), 0.0);
    specularC = u.specular * pow(RdotV, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * baseColor;
}

fn blinnPhongLighting(N: vec3<f32>, fragWorldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(u.lightPos - fragWorldPos);
  let V = normalize(u.camPos - fragWorldPos);
  let H = normalize(L + V);
  let ambientC = u.ambient * u.lightColor;
  let NdotL = max(dot(N, L), 0.0);
  let diffuseC = u.diffuse * NdotL * u.lightColor;

  var specularC = vec3<f32>(0.0);
  if (NdotL > 0.0) {
    let NdotH = max(dot(N, H), 0.0);
    specularC = u.specular * pow(NdotH, u.shininess) * u.lightColor;
  }

  return (ambientC + diffuseC + specularC) * u.objectColor;
}

fn checkerColor(uv: vec2<f32>) -> vec3<f32> {
  let tiled = floor(uv * 10.0);
  let parity = fract((tiled.x + tiled.y) * 0.5) * 2.0;
  let dark = vec3<f32>(0.16, 0.22, 0.34);
  let light = vec3<f32>(0.82, 0.88, 0.98);
  return dark * (1.0 - parity) + light * parity;
}

fn deferredPhong(normal: vec3<f32>, worldPos: vec3<f32>) -> vec3<f32> {
  let L = normalize(lightU.lightPos - worldPos);
  let V = normalize(lightU.camPos - worldPos);
  let ambientC = lightU.ambient * lightU.lightColor;
  let NdotL = max(dot(normal, L), 0.0);
  let diffuseC = lightU.diffuse * NdotL * lightU.lightColor;

  var specularC = vec3<f32>(0.0);
  if (NdotL > 0.0) {
    let R = reflect(-L, normal);
    let RdotV = max(dot(R, V), 0.0);
    specularC = lightU.specular * pow(RdotV, lightU.shininess) * lightU.lightColor;
  }

  return (ambientC + diffuseC + specularC) * lightU.objectColor;
}

@vertex
fn vs_main(input: VSIn) -> VSOut {
  var out: VSOut;
  let worldPos4 = u.model * vec4<f32>(input.position, 1.0);
  let worldNormal4 = u.normalMat * vec4<f32>(input.normal, 0.0);

  out.clipPos = u.mvp * vec4<f32>(input.position, 1.0);
  out.worldPos = worldPos4.xyz;
  out.worldNormal = normalize(worldNormal4.xyz);
  out.uv = input.uv;
  out.bary = input.bary;
  out.depthValue = out.clipPos.z / out.clipPos.w;
  return out;
}

@fragment
fn fs_main(input: VSOut) -> FSOut {
  let N = normalize(input.worldNormal);
  var color = phongLighting(N, input.worldPos);

  if (u.model_id == 1u) {
    color = gouraudLighting(N, input.worldPos);
  } else if (u.model_id == 3u) {
    let edge = min(input.bary.x, min(input.bary.y, input.bary.z));
    let wire = 1.0 - smoothstep(0.0, 0.02, edge);
    let fill = 1.0 - wire;
    color = vec3<f32>(fill);
  } else if (u.model_id == 4u) {
    color = N * 0.5 + vec3<f32>(0.5);
  } else if (u.model_id == 5u) {
    var tex = vec3<f32>(0.93, 0.92, 0.87);
    if (u.useTexture == 1u) {
      tex = textureSample(objectTexture, objectSampler, input.uv).rgb;
    }
    color = phongBaseColor(N, input.worldPos, tex);
  } else if (u.model_id == 6u) {
    let depth = clamp((input.depthValue + 1.0) * 0.5, 0.0, 1.0);
    color = vec3<f32>(depth);
  } else if (u.model_id == 7u) {
    color = vec3<f32>(input.uv.x, input.uv.y, 0.0);
  }

  var out: FSOut;
  out.color = vec4<f32>(color, 1.0);
  out.normalBuffer = vec4<f32>(N, 1.0);
  out.positionBuffer = vec4<f32>(input.worldPos, 1.0);
  return out;
}

@vertex
fn vs_fullscreen(@builtin(vertex_index) vertexIndex: u32) -> FullscreenOut {
  var out: FullscreenOut;
  let pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -3.0),
    vec2<f32>(-1.0, 1.0),
    vec2<f32>(3.0, 1.0),
  );
  let uv = array<vec2<f32>, 3>(
    vec2<f32>(0.0, 2.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(2.0, 0.0),
  );
  out.clipPos = vec4<f32>(pos[vertexIndex], 0.0, 1.0);
  out.uv = uv[vertexIndex];
  return out;
}

@fragment
fn fs_lighting(input: FullscreenOut) -> @location(0) vec4<f32> {
  let normalSample = textureSample(normalTex, lightSampler, input.uv);
  let positionSample = textureSample(positionTex, lightSampler, input.uv);

  if (normalSample.a < 0.5 || positionSample.a < 0.5) {
    return vec4<f32>(0.08, 0.08, 0.12, 1.0);
  }

  let normal = normalize(normalSample.xyz);
  let worldPos = positionSample.xyz;
  let color = deferredPhong(normal, worldPos);
  return vec4<f32>(color, 1.0);
}
