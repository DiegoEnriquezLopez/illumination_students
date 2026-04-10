(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))n(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const s of i.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&n(s)}).observe(document,{childList:!0,subtree:!0});function a(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function n(r){if(r.ep)return;r.ep=!0;const i=a(r);fetch(r.href,i)}})();const shaderCode=`// shader.wgsl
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
`,vec3={add(e,t){return[e[0]+t[0],e[1]+t[1],e[2]+t[2]]},sub(e,t){return[e[0]-t[0],e[1]-t[1],e[2]-t[2]]},scale(e,t){return[e[0]*t,e[1]*t,e[2]*t]},dot(e,t){return e[0]*t[0]+e[1]*t[1]+e[2]*t[2]},cross(e,t){return[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]]},normalize(e){const t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]}},mat4={identity(){const e=new Float32Array(16);return e[0]=1,e[5]=1,e[10]=1,e[15]=1,e},multiply(e,t){const a=new Float32Array(16);for(let n=0;n<4;n++)for(let r=0;r<4;r++)a[n*4+r]=e[0+r]*t[n*4+0]+e[4+r]*t[n*4+1]+e[8+r]*t[n*4+2]+e[12+r]*t[n*4+3];return a},transpose(e){const t=new Float32Array(16);for(let a=0;a<4;a++)for(let n=0;n<4;n++)t[n*4+a]=e[a*4+n];return t},invert(e){const t=new Float32Array(16),a=e[0],n=e[1],r=e[2],i=e[3],s=e[4],c=e[5],o=e[6],d=e[7],l=e[8],u=e[9],h=e[10],f=e[11],_=e[12],b=e[13],v=e[14],g=e[15],x=a*c-n*s,T=a*o-r*s,E=a*d-i*s,y=n*o-r*c,w=n*d-i*c,p=r*d-i*o,M=l*b-u*_,P=l*v-h*_,O=l*g-f*_,k=u*v-h*b,I=u*g-f*b,B=h*g-f*v;let m=x*B-T*I+E*k+y*O-w*P+p*M;return m?(m=1/m,t[0]=(c*B-o*I+d*k)*m,t[1]=(o*O-s*B-d*P)*m,t[2]=(s*I-c*O+d*M)*m,t[3]=(c*P-s*k-o*M)*m,t[4]=(r*I-n*B-i*k)*m,t[5]=(a*B-r*O+i*P)*m,t[6]=(n*O-a*I-i*M)*m,t[7]=(a*k-n*P+r*M)*m,t[8]=(b*p-v*w+g*y)*m,t[9]=(v*E-_*p-g*T)*m,t[10]=(_*w-b*E+g*x)*m,t[11]=(b*T-_*y-v*x)*m,t[12]=(h*w-u*p-f*y)*m,t[13]=(l*p-h*E+f*T)*m,t[14]=(u*E-l*w-f*x)*m,t[15]=(l*y-u*T+h*x)*m,t):mat4.identity()},normalMatrix(e){return mat4.transpose(mat4.invert(e))},translation(e,t,a){const n=mat4.identity();return n[12]=e,n[13]=t,n[14]=a,n},scaling(e,t,a){const n=mat4.identity();return n[0]=e,n[5]=t,n[10]=a,n},rotationX(e){const t=Math.cos(e),a=Math.sin(e),n=mat4.identity();return n[5]=t,n[6]=a,n[9]=-a,n[10]=t,n},rotationY(e){const t=Math.cos(e),a=Math.sin(e),n=mat4.identity();return n[0]=t,n[2]=-a,n[8]=a,n[10]=t,n},rotationZ(e){const t=Math.cos(e),a=Math.sin(e),n=mat4.identity();return n[0]=t,n[1]=a,n[4]=-a,n[5]=t,n},rotateX(e,t){return mat4.multiply(e,mat4.rotationX(t))},rotateY(e,t){return mat4.multiply(e,mat4.rotationY(t))},rotateZ(e,t){return mat4.multiply(e,mat4.rotationZ(t))},perspective(e,t,a,n){const r=1/Math.tan(e/2),i=new Float32Array(16);return i[0]=r/t,i[5]=r,i[10]=n/(a-n),i[11]=-1,i[14]=n*a/(a-n),i},lookAt(e,t,a){const n=vec3.normalize(vec3.sub(e,t)),r=vec3.normalize(vec3.cross(a,n)),i=vec3.cross(n,r),s=new Float32Array(16);return s[0]=r[0],s[4]=r[1],s[8]=r[2],s[12]=-vec3.dot(r,e),s[1]=i[0],s[5]=i[1],s[9]=i[2],s[13]=-vec3.dot(i,e),s[2]=n[0],s[6]=n[1],s[10]=n[2],s[14]=-vec3.dot(n,e),s[3]=0,s[7]=0,s[11]=0,s[15]=1,s}};class Camera{position=[0,0,6];target=[0,0,0];distance=6;yaw=-Math.PI/2;pitch=0;moveSpeed=3.5;turnSpeed=1.9;clampPitch(){const t=Math.PI/2-.01;this.pitch>t&&(this.pitch=t),this.pitch<-t&&(this.pitch=-t)}getForward(){const t=Math.cos(this.pitch);return vec3.normalize([Math.cos(this.yaw)*t,Math.sin(this.pitch),Math.sin(this.yaw)*t])}updateOrbitPosition(){const t=this.getForward();this.position=[this.target[0]-t[0]*this.distance,this.target[1]-t[1]*this.distance,this.target[2]-t[2]*this.distance]}orbit(t,a){this.yaw+=t,this.pitch+=a,this.clampPitch(),this.updateOrbitPosition()}getViewMatrix(){return mat4.lookAt(this.position,this.target,[0,1,0])}setOrbitTarget(t){this.target=[...t],this.updateOrbitPosition()}setOrbitDistance(t){this.distance=Math.max(t,.01),this.updateOrbitPosition()}update(t,a){t.has("ArrowLeft")&&(this.yaw-=this.turnSpeed*a),t.has("ArrowRight")&&(this.yaw+=this.turnSpeed*a),t.has("ArrowUp")&&(this.pitch+=this.turnSpeed*a),t.has("ArrowDown")&&(this.pitch-=this.turnSpeed*a),this.clampPitch(),this.updateOrbitPosition()}}const gui={modelId:2,wireframe:!1,ambient:.14,diffuse:.78,specular:.12,shininess:32,lightX:3.8,lightY:3.4,lightZ:4.6,autoRotLight:!1,objectColor:"#6f96e3",lightColor:"#ffffff"};function hexToRgb(e){const t=parseInt(e.slice(1),16);return[(t>>16&255)/255,(t>>8&255)/255,(t&255)/255]}const MODEL_DESCS={1:"Gouraud: lighting computed per vertex and interpolated across the face.",2:"Phong: normals interpolated per fragment, lighting per pixel.",3:"Wireframe: black edges on white fill, hidden surfaces removed by z-buffer.",4:"Normals: world-space normals encoded as RGB.",5:"Texture: procedural checker texture mapped with UVs.",6:"Depth: grayscale from near to far using fragment depth.",7:"UV Coords: U in red and V in green."};function updateLightDisplay(e,t){const a=document.getElementById("lightX"),n=document.getElementById("lightX-val"),r=document.getElementById("lightZ"),i=document.getElementById("lightZ-val");a&&(a.value=e.toFixed(1)),n&&(n.textContent=e.toFixed(1)),r&&(r.value=t.toFixed(1)),i&&(i.textContent=t.toFixed(1))}function slider(e,t,a,n,r,i){return`
  <div class="slider-row">
    <span class="slider-label">${t}</span>
    <input type="range" id="${e}" min="${a}" max="${n}" step="${r}" value="${i}">
    <span class="slider-val" id="${e}-val">${i}</span>
  </div>`}function initGUI(e){const t=document.createElement("div");t.id="gui",t.innerHTML=`
<div class="gui-shell">
  <aside class="gui-panel gui-panel-left">
    <div class="gui-title">PIPELINE</div>

    <div class="gui-section">
      <div class="gui-label">ADD OBJECT</div>
      <div class="btn-grid btn-grid-2">
        <button class="tool-btn" id="add-sphere">Sphere</button>
        <button class="tool-btn" id="add-cube">Cube</button>
      </div>
    </div>

    <div class="gui-section">
      <div class="gui-label">ADD OBJ MODEL</div>
      <div class="file-row">
        <input class="file-input" id="obj-upload" type="file" accept=".obj">
        <span class="file-name" id="obj-file-name">Ningún archivo seleccionado</span>
      </div>
    </div>

    <div class="gui-section">
      <div class="gui-label">RENDER MODE (GLOBAL)</div>
      <div class="btn-grid btn-grid-3">
        <button class="render-btn tool-btn" data-id="1">Gouraud</button>
        <button class="render-btn tool-btn active" data-id="2">Phong</button>
        <button class="render-btn tool-btn" data-id="4">Normals</button>
        <button class="render-btn tool-btn" data-id="3" id="wireframe-btn" type="button">Wireframe</button>
        <button class="render-btn tool-btn" data-id="6">Depth</button>
        <button class="render-btn tool-btn" data-id="5">Texture</button>
      </div>
      <button class="render-btn tool-btn tool-btn-wide" data-id="7" type="button">UV Coords</button>
      <div class="model-desc" id="model-desc"></div>
    </div>

    <div class="gui-section gui-section-last">
      <div class="gui-label">GLOBAL LIGHT COLOR</div>
      <div class="color-row"><span>Light</span><input type="color" id="lightColor" value="${gui.lightColor}"></div>
    </div>

    <div class="gui-hint">
      No selection: drag orbits camera<br>
      Object selected: drag rotates object<br>
      Scroll: zoom toward target
    </div>
  </aside>

  <aside class="gui-panel gui-panel-right">
    <div class="gui-title">SCENE</div>

    <div class="gui-section">
      <div class="scene-list" id="scene-list"></div>
      <button class="tool-btn tool-btn-wide tool-btn-muted" id="deselect-btn" type="button">Deselect</button>
      <button class="tool-btn tool-btn-wide tool-btn-danger" id="remove-btn" type="button">Remove</button>
    </div>

    <div class="gui-section">
      <div class="gui-subtitle" id="selection-title">NO SELECTION -- CAMERA ORBIT MODE</div>
      <div class="gui-label">TRANSFORM</div>
      ${slider("tx","Translate X",-8,8,.1,0)}
      ${slider("ty","Translate Y",-8,8,.1,0)}
      ${slider("tz","Translate Z",-8,8,.1,0)}
      ${slider("rx","Rotate X",-180,180,1,0)}
      ${slider("ry","Rotate Y",-180,180,1,0)}
      ${slider("rz","Rotate Z",-180,180,1,0)}
      ${slider("sx","Scale X",.2,2,.01,1)}
      ${slider("sy","Scale Y",.2,2,.01,1)}
      ${slider("sz","Scale Z",.2,2,.01,1)}
    </div>

    <div class="gui-section">
      <div class="gui-label">MATERIAL</div>
      ${slider("ambient","Ambient (Ka)",0,1,.01,gui.ambient)}
      ${slider("diffuse","Diffuse (Kd)",0,1,.01,gui.diffuse)}
      ${slider("specular","Specular (Ks)",0,1,.01,gui.specular)}
      ${slider("shininess","Shininess (n)",1,256,1,gui.shininess)}
      <div class="color-row"><span>Object color</span><input type="color" id="objectColor" value="${gui.objectColor}"></div>
    </div>

    <div class="gui-section gui-section-last">
      <div class="gui-label">TEXTURE (SPHERICAL UV)</div>
      <div class="file-row">
        <input class="file-input" id="texture-upload" type="file" accept="image/*">
        <span class="file-name" id="texture-file-name">Ningún archivo seleccionado</span>
      </div>
      <label class="checkbox-row checkbox-row-compact">
        <input type="checkbox" id="use-texture"> Use texture
      </label>
      <div class="model-desc">Phong: normals interpolated per fragment, lighting per pixel.</div>
    </div>
  </aside>
</div>`,document.body.appendChild(t),document.getElementById("add-sphere").addEventListener("click",()=>e.onAddShape("sphere")),document.getElementById("add-cube").addEventListener("click",()=>e.onAddShape("cube")),document.getElementById("obj-upload").addEventListener("change",a=>{const n=a.target.files?.[0];n&&(document.getElementById("obj-file-name").textContent=n.name,e.onAddObjFile(n))}),document.getElementById("deselect-btn").addEventListener("click",e.onDeselect),document.getElementById("remove-btn").addEventListener("click",e.onRemoveSelected),document.querySelectorAll(".render-btn").forEach(a=>{a.addEventListener("click",()=>{gui.modelId=Number(a.dataset.id),document.querySelectorAll(".render-btn").forEach(n=>n.classList.remove("active")),a.classList.add("active"),document.getElementById("model-desc").textContent=MODEL_DESCS[gui.modelId]})}),["ambient","diffuse","specular","shininess"].forEach(a=>{const n=document.getElementById(a),r=document.getElementById(`${a}-val`);n.addEventListener("input",()=>{gui[a]=parseFloat(n.value),r.textContent=n.value})}),["tx","ty","tz","rx","ry","rz","sx","sy","sz"].forEach(a=>{const n=document.getElementById(a),r=document.getElementById(`${a}-val`);n.addEventListener("input",()=>{r.textContent=n.value,e.onTransformChange(a,parseFloat(n.value))})}),document.getElementById("objectColor").addEventListener("input",a=>{gui.objectColor=a.target.value}),document.getElementById("lightColor").addEventListener("input",a=>{gui.lightColor=a.target.value}),document.getElementById("texture-upload").addEventListener("change",a=>{const n=a.target.files?.[0];n&&(document.getElementById("texture-file-name").textContent=n.name,e.onTextureUpload(n))}),document.getElementById("use-texture").addEventListener("change",a=>{e.onToggleUseTexture(a.target.checked)}),document.getElementById("model-desc").textContent=MODEL_DESCS[gui.modelId]}function updateSceneList(e,t){const a=document.getElementById("scene-list");a&&(a.innerHTML=e.map(n=>`<button class="scene-item${n.active?" active":""}" data-id="${n.id}">${n.label}</button>`).join(""),a.querySelectorAll(".scene-item").forEach(n=>{n.addEventListener("click",()=>t(Number(n.dataset.id)))}))}function updateSelectionState(e){const t=document.getElementById("selection-title");t&&(t.textContent=e?e.title:"NO SELECTION -- CAMERA ORBIT MODE");const a=e?.values??{tx:0,ty:0,tz:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1};Object.keys(a).forEach(n=>{const r=document.getElementById(n),i=document.getElementById(`${n}-val`);!r||!i||(r.value=String(a[n]),i.textContent=String(a[n]))})}function updateTextureState(e){const t=document.getElementById("texture-file-name"),a=document.getElementById("use-texture");t&&(t.textContent=e?.fileName||"Ningún archivo seleccionado"),a&&(a.checked=e?.useTexture??!1)}var webglObjLoader_min$1={exports:{}},webglObjLoader_min=webglObjLoader_min$1.exports,hasRequiredWebglObjLoader_min;function requireWebglObjLoader_min(){return hasRequiredWebglObjLoader_min||(hasRequiredWebglObjLoader_min=1,(function(module,exports$1){(function(e,t){module.exports=t()})(typeof self<"u"?self:webglObjLoader_min,(function(){return(function(e){var t={};function a(n){if(t[n])return t[n].exports;var r=t[n]={i:n,l:!1,exports:{}};return e[n].call(r.exports,r,r.exports,a),r.l=!0,r.exports}return a.m=e,a.c=t,a.d=function(n,r,i){a.o(n,r)||Object.defineProperty(n,r,{enumerable:!0,get:i})},a.r=function(n){typeof Symbol<"u"&&Symbol.toStringTag&&Object.defineProperty(n,Symbol.toStringTag,{value:"Module"}),Object.defineProperty(n,"__esModule",{value:!0})},a.t=function(n,r){if(1&r&&(n=a(n)),8&r||4&r&&typeof n=="object"&&n&&n.__esModule)return n;var i=Object.create(null);if(a.r(i),Object.defineProperty(i,"default",{enumerable:!0,value:n}),2&r&&typeof n!="string")for(var s in n)a.d(i,s,(function(c){return n[c]}).bind(null,s));return i},a.n=function(n){var r=n&&n.__esModule?function(){return n.default}:function(){return n};return a.d(r,"a",r),r},a.o=function(n,r){return Object.prototype.hasOwnProperty.call(n,r)},a.p="/",a(a.s=0)})({"./src/index.ts":function(module,__webpack_exports__,__webpack_require__){eval(`__webpack_require__.r(__webpack_exports__);
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "OBJ", function() { return OBJ; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "version", function() { return version; });
/* harmony import */ var _mesh__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./mesh */ "./src/mesh.ts");
/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "Mesh", function() { return _mesh__WEBPACK_IMPORTED_MODULE_0__["default"]; });

/* harmony import */ var _material__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./material */ "./src/material.ts");
/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "Material", function() { return _material__WEBPACK_IMPORTED_MODULE_1__["Material"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "MaterialLibrary", function() { return _material__WEBPACK_IMPORTED_MODULE_1__["MaterialLibrary"]; });

/* harmony import */ var _layout__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! ./layout */ "./src/layout.ts");
/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "Attribute", function() { return _layout__WEBPACK_IMPORTED_MODULE_2__["Attribute"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "DuplicateAttributeException", function() { return _layout__WEBPACK_IMPORTED_MODULE_2__["DuplicateAttributeException"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "Layout", function() { return _layout__WEBPACK_IMPORTED_MODULE_2__["Layout"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "TYPES", function() { return _layout__WEBPACK_IMPORTED_MODULE_2__["TYPES"]; });

/* harmony import */ var _utils__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! ./utils */ "./src/utils.ts");
/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "downloadModels", function() { return _utils__WEBPACK_IMPORTED_MODULE_3__["downloadModels"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "downloadMeshes", function() { return _utils__WEBPACK_IMPORTED_MODULE_3__["downloadMeshes"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "initMeshBuffers", function() { return _utils__WEBPACK_IMPORTED_MODULE_3__["initMeshBuffers"]; });

/* harmony reexport (safe) */ __webpack_require__.d(__webpack_exports__, "deleteMeshBuffers", function() { return _utils__WEBPACK_IMPORTED_MODULE_3__["deleteMeshBuffers"]; });





const version = "2.0.3";
const OBJ = {
    Attribute: _layout__WEBPACK_IMPORTED_MODULE_2__["Attribute"],
    DuplicateAttributeException: _layout__WEBPACK_IMPORTED_MODULE_2__["DuplicateAttributeException"],
    Layout: _layout__WEBPACK_IMPORTED_MODULE_2__["Layout"],
    Material: _material__WEBPACK_IMPORTED_MODULE_1__["Material"],
    MaterialLibrary: _material__WEBPACK_IMPORTED_MODULE_1__["MaterialLibrary"],
    Mesh: _mesh__WEBPACK_IMPORTED_MODULE_0__["default"],
    TYPES: _layout__WEBPACK_IMPORTED_MODULE_2__["TYPES"],
    downloadModels: _utils__WEBPACK_IMPORTED_MODULE_3__["downloadModels"],
    downloadMeshes: _utils__WEBPACK_IMPORTED_MODULE_3__["downloadMeshes"],
    initMeshBuffers: _utils__WEBPACK_IMPORTED_MODULE_3__["initMeshBuffers"],
    deleteMeshBuffers: _utils__WEBPACK_IMPORTED_MODULE_3__["deleteMeshBuffers"],
    version,
};
/**
 * @namespace
 */



//# sourceURL=webpack:///./src/index.ts?`)},"./src/layout.ts":function(module,__webpack_exports__,__webpack_require__){eval(`__webpack_require__.r(__webpack_exports__);
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "TYPES", function() { return TYPES; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "DuplicateAttributeException", function() { return DuplicateAttributeException; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "Attribute", function() { return Attribute; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "Layout", function() { return Layout; });
var TYPES;
(function (TYPES) {
    TYPES["BYTE"] = "BYTE";
    TYPES["UNSIGNED_BYTE"] = "UNSIGNED_BYTE";
    TYPES["SHORT"] = "SHORT";
    TYPES["UNSIGNED_SHORT"] = "UNSIGNED_SHORT";
    TYPES["FLOAT"] = "FLOAT";
})(TYPES || (TYPES = {}));
/**
 * An exception for when two or more of the same attributes are found in the
 * same layout.
 * @private
 */
class DuplicateAttributeException extends Error {
    /**
     * Create a DuplicateAttributeException
     * @param {Attribute} attribute - The attribute that was found more than
     *        once in the {@link Layout}
     */
    constructor(attribute) {
        super(\`found duplicate attribute: \${attribute.key}\`);
    }
}
/**
 * Represents how a vertex attribute should be packed into an buffer.
 * @private
 */
class Attribute {
    /**
     * Create an attribute. Do not call this directly, use the predefined
     * constants.
     * @param {string} key - The name of this attribute as if it were a key in
     *        an Object. Use the camel case version of the upper snake case
     *        const name.
     * @param {number} size - The number of components per vertex attribute.
     *        Must be 1, 2, 3, or 4.
     * @param {string} type - The data type of each component for this
     *        attribute. Possible values:<br/>
     *        "BYTE": signed 8-bit integer, with values in [-128, 127]<br/>
     *        "SHORT": signed 16-bit integer, with values in
     *            [-32768, 32767]<br/>
     *        "UNSIGNED_BYTE": unsigned 8-bit integer, with values in
     *            [0, 255]<br/>
     *        "UNSIGNED_SHORT": unsigned 16-bit integer, with values in
     *            [0, 65535]<br/>
     *        "FLOAT": 32-bit floating point number
     * @param {boolean} normalized - Whether integer data values should be
     *        normalized when being casted to a float.<br/>
     *        If true, signed integers are normalized to [-1, 1].<br/>
     *        If true, unsigned integers are normalized to [0, 1].<br/>
     *        For type "FLOAT", this parameter has no effect.
     */
    constructor(key, size, type, normalized = false) {
        this.key = key;
        this.size = size;
        this.type = type;
        this.normalized = normalized;
        switch (type) {
            case "BYTE":
            case "UNSIGNED_BYTE":
                this.sizeOfType = 1;
                break;
            case "SHORT":
            case "UNSIGNED_SHORT":
                this.sizeOfType = 2;
                break;
            case "FLOAT":
                this.sizeOfType = 4;
                break;
            default:
                throw new Error(\`Unknown gl type: \${type}\`);
        }
        this.sizeInBytes = this.sizeOfType * size;
    }
}
/**
 * A class to represent the memory layout for a vertex attribute array. Used by
 * {@link Mesh}'s TBD(...) method to generate a packed array from mesh data.
 * <p>
 * Layout can sort of be thought of as a C-style struct declaration.
 * {@link Mesh}'s TBD(...) method will use the {@link Layout} instance to
 * pack an array in the given attribute order.
 * <p>
 * Layout also is very helpful when calling a WebGL context's
 * <code>vertexAttribPointer</code> method. If you've created a buffer using
 * a Layout instance, then the same Layout instance can be used to determine
 * the size, type, normalized, stride, and offset parameters for
 * <code>vertexAttribPointer</code>.
 * <p>
 * For example:
 * <pre><code>
 *
 * const index = glctx.getAttribLocation(shaderProgram, "pos");
 * glctx.vertexAttribPointer(
 *   layout.position.size,
 *   glctx[layout.position.type],
 *   layout.position.normalized,
 *   layout.position.stride,
 *   layout.position.offset);
 * </code></pre>
 * @see {@link Mesh}
 */
class Layout {
    /**
     * Create a Layout object. This constructor will throw if any duplicate
     * attributes are given.
     * @param {Array} ...attributes - An ordered list of attributes that
     *        describe the desired memory layout for each vertex attribute.
     *        <p>
     *
     * @see {@link Mesh}
     */
    constructor(...attributes) {
        this.attributes = attributes;
        this.attributeMap = {};
        let offset = 0;
        let maxStrideMultiple = 0;
        for (const attribute of attributes) {
            if (this.attributeMap[attribute.key]) {
                throw new DuplicateAttributeException(attribute);
            }
            // Add padding to satisfy WebGL's requirement that all
            // vertexAttribPointer calls have an offset that is a multiple of
            // the type size.
            if (offset % attribute.sizeOfType !== 0) {
                offset += attribute.sizeOfType - (offset % attribute.sizeOfType);
                console.warn("Layout requires padding before " + attribute.key + " attribute");
            }
            this.attributeMap[attribute.key] = {
                attribute: attribute,
                size: attribute.size,
                type: attribute.type,
                normalized: attribute.normalized,
                offset: offset,
            };
            offset += attribute.sizeInBytes;
            maxStrideMultiple = Math.max(maxStrideMultiple, attribute.sizeOfType);
        }
        // Add padding to the end to satisfy WebGL's requirement that all
        // vertexAttribPointer calls have a stride that is a multiple of the
        // type size. Because we're putting differently sized attributes into
        // the same buffer, it must be padded to a multiple of the largest
        // type size.
        if (offset % maxStrideMultiple !== 0) {
            offset += maxStrideMultiple - (offset % maxStrideMultiple);
            console.warn("Layout requires padding at the back");
        }
        this.stride = offset;
        for (const attribute of attributes) {
            this.attributeMap[attribute.key].stride = this.stride;
        }
    }
}
// Geometry attributes
/**
 * Attribute layout to pack a vertex's x, y, & z as floats
 *
 * @see {@link Layout}
 */
Layout.POSITION = new Attribute("position", 3, TYPES.FLOAT);
/**
 * Attribute layout to pack a vertex's normal's x, y, & z as floats
 *
 * @see {@link Layout}
 */
Layout.NORMAL = new Attribute("normal", 3, TYPES.FLOAT);
/**
 * Attribute layout to pack a vertex's normal's x, y, & z as floats.
 * <p>
 * This value will be computed on-the-fly based on the texture coordinates.
 * If no texture coordinates are available, the generated value will default to
 * 0, 0, 0.
 *
 * @see {@link Layout}
 */
Layout.TANGENT = new Attribute("tangent", 3, TYPES.FLOAT);
/**
 * Attribute layout to pack a vertex's normal's bitangent x, y, & z as floats.
 * <p>
 * This value will be computed on-the-fly based on the texture coordinates.
 * If no texture coordinates are available, the generated value will default to
 * 0, 0, 0.
 * @see {@link Layout}
 */
Layout.BITANGENT = new Attribute("bitangent", 3, TYPES.FLOAT);
/**
 * Attribute layout to pack a vertex's texture coordinates' u & v as floats
 *
 * @see {@link Layout}
 */
Layout.UV = new Attribute("uv", 2, TYPES.FLOAT);
// Material attributes
/**
 * Attribute layout to pack an unsigned short to be interpreted as a the index
 * into a {@link Mesh}'s materials list.
 * <p>
 * The intention of this value is to send all of the {@link Mesh}'s materials
 * into multiple shader uniforms and then reference the current one by this
 * vertex attribute.
 * <p>
 * example glsl code:
 *
 * <pre><code>
 *  // this is bound using MATERIAL_INDEX
 *  attribute int materialIndex;
 *
 *  struct Material {
 *    vec3 diffuse;
 *    vec3 specular;
 *    vec3 specularExponent;
 *  };
 *
 *  uniform Material materials[MAX_MATERIALS];
 *
 *  // ...
 *
 *  vec3 diffuse = materials[materialIndex];
 *
 * </code></pre>
 * TODO: More description & test to make sure subscripting by attributes even
 * works for webgl
 *
 * @see {@link Layout}
 */
Layout.MATERIAL_INDEX = new Attribute("materialIndex", 1, TYPES.SHORT);
Layout.MATERIAL_ENABLED = new Attribute("materialEnabled", 1, TYPES.UNSIGNED_SHORT);
Layout.AMBIENT = new Attribute("ambient", 3, TYPES.FLOAT);
Layout.DIFFUSE = new Attribute("diffuse", 3, TYPES.FLOAT);
Layout.SPECULAR = new Attribute("specular", 3, TYPES.FLOAT);
Layout.SPECULAR_EXPONENT = new Attribute("specularExponent", 3, TYPES.FLOAT);
Layout.EMISSIVE = new Attribute("emissive", 3, TYPES.FLOAT);
Layout.TRANSMISSION_FILTER = new Attribute("transmissionFilter", 3, TYPES.FLOAT);
Layout.DISSOLVE = new Attribute("dissolve", 1, TYPES.FLOAT);
Layout.ILLUMINATION = new Attribute("illumination", 1, TYPES.UNSIGNED_SHORT);
Layout.REFRACTION_INDEX = new Attribute("refractionIndex", 1, TYPES.FLOAT);
Layout.SHARPNESS = new Attribute("sharpness", 1, TYPES.FLOAT);
Layout.MAP_DIFFUSE = new Attribute("mapDiffuse", 1, TYPES.SHORT);
Layout.MAP_AMBIENT = new Attribute("mapAmbient", 1, TYPES.SHORT);
Layout.MAP_SPECULAR = new Attribute("mapSpecular", 1, TYPES.SHORT);
Layout.MAP_SPECULAR_EXPONENT = new Attribute("mapSpecularExponent", 1, TYPES.SHORT);
Layout.MAP_DISSOLVE = new Attribute("mapDissolve", 1, TYPES.SHORT);
Layout.ANTI_ALIASING = new Attribute("antiAliasing", 1, TYPES.UNSIGNED_SHORT);
Layout.MAP_BUMP = new Attribute("mapBump", 1, TYPES.SHORT);
Layout.MAP_DISPLACEMENT = new Attribute("mapDisplacement", 1, TYPES.SHORT);
Layout.MAP_DECAL = new Attribute("mapDecal", 1, TYPES.SHORT);
Layout.MAP_EMISSIVE = new Attribute("mapEmissive", 1, TYPES.SHORT);


//# sourceURL=webpack:///./src/layout.ts?`)},"./src/material.ts":function(module,__webpack_exports__,__webpack_require__){eval(`__webpack_require__.r(__webpack_exports__);
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "Material", function() { return Material; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "MaterialLibrary", function() { return MaterialLibrary; });
/**
 * The Material class.
 */
class Material {
    constructor(name) {
        this.name = name;
        /**
         * Constructor
         * @param {String} name the unique name of the material
         */
        // The values for the following attibutes
        // are an array of R, G, B normalized values.
        // Ka - Ambient Reflectivity
        this.ambient = [0, 0, 0];
        // Kd - Defuse Reflectivity
        this.diffuse = [0, 0, 0];
        // Ks
        this.specular = [0, 0, 0];
        // Ke
        this.emissive = [0, 0, 0];
        // Tf
        this.transmissionFilter = [0, 0, 0];
        // d
        this.dissolve = 0;
        // valid range is between 0 and 1000
        this.specularExponent = 0;
        // either d or Tr; valid values are normalized
        this.transparency = 0;
        // illum - the enum of the illumination model to use
        this.illumination = 0;
        // Ni - Set to "normal" (air).
        this.refractionIndex = 1;
        // sharpness
        this.sharpness = 0;
        // map_Kd
        this.mapDiffuse = emptyTextureOptions();
        // map_Ka
        this.mapAmbient = emptyTextureOptions();
        // map_Ks
        this.mapSpecular = emptyTextureOptions();
        // map_Ns
        this.mapSpecularExponent = emptyTextureOptions();
        // map_d
        this.mapDissolve = emptyTextureOptions();
        // map_aat
        this.antiAliasing = false;
        // map_bump or bump
        this.mapBump = emptyTextureOptions();
        // disp
        this.mapDisplacement = emptyTextureOptions();
        // decal
        this.mapDecal = emptyTextureOptions();
        // map_Ke
        this.mapEmissive = emptyTextureOptions();
        // refl - when the reflection type is a cube, there will be multiple refl
        //        statements for each side of the cube. If it's a spherical
        //        reflection, there should only ever be one.
        this.mapReflections = [];
    }
}
const SENTINEL_MATERIAL = new Material("sentinel");
/**
 * https://en.wikipedia.org/wiki/Wavefront_.obj_file
 * http://paulbourke.net/dataformats/mtl/
 */
class MaterialLibrary {
    constructor(data) {
        this.data = data;
        /**
         * Constructs the Material Parser
         * @param mtlData the MTL file contents
         */
        this.currentMaterial = SENTINEL_MATERIAL;
        this.materials = {};
        this.parse();
    }
    /* eslint-disable camelcase */
    /* the function names here disobey camelCase conventions
     to make parsing/routing easier. see the parse function
     documentation for more information. */
    /**
     * Creates a new Material object and adds to the registry.
     * @param tokens the tokens associated with the directive
     */
    parse_newmtl(tokens) {
        const name = tokens[0];
        // console.info('Parsing new Material:', name);
        this.currentMaterial = new Material(name);
        this.materials[name] = this.currentMaterial;
    }
    /**
     * See the documenation for parse_Ka below for a better understanding.
     *
     * Given a list of possible color tokens, returns an array of R, G, and B
     * color values.
     *
     * @param tokens the tokens associated with the directive
     * @return {*} a 3 element array containing the R, G, and B values
     * of the color.
     */
    parseColor(tokens) {
        if (tokens[0] == "spectral") {
            throw new Error("The MTL parser does not support spectral curve files. You will " +
                "need to convert the MTL colors to either RGB or CIEXYZ.");
        }
        if (tokens[0] == "xyz") {
            throw new Error("The MTL parser does not currently support XYZ colors. Either convert the " +
                "XYZ values to RGB or create an issue to add support for XYZ");
        }
        // from my understanding of the spec, RGB values at this point
        // will either be 3 floats or exactly 1 float, so that's the check
        // that i'm going to perform here
        if (tokens.length == 3) {
            const [x, y, z] = tokens;
            return [parseFloat(x), parseFloat(y), parseFloat(z)];
        }
        // Since tokens at this point has a length of 3, we're going to assume
        // it's exactly 1, skipping the check for 2.
        const value = parseFloat(tokens[0]);
        // in this case, all values are equivalent
        return [value, value, value];
    }
    /**
     * Parse the ambient reflectivity
     *
     * A Ka directive can take one of three forms:
     *   - Ka r g b
     *   - Ka spectral file.rfl
     *   - Ka xyz x y z
     * These three forms are mutually exclusive in that only one
     * declaration can exist per material. It is considered a syntax
     * error otherwise.
     *
     * The "Ka" form specifies the ambient reflectivity using RGB values.
     * The "g" and "b" values are optional. If only the "r" value is
     * specified, then the "g" and "b" values are assigned the value of
     * "r". Values are normally in the range 0.0 to 1.0. Values outside
     * of this range increase or decrease the reflectivity accordingly.
     *
     * The "Ka spectral" form specifies the ambient reflectivity using a
     * spectral curve. "file.rfl" is the name of the ".rfl" file containing
     * the curve data. "factor" is an optional argument which is a multiplier
     * for the values in the .rfl file and defaults to 1.0 if not specified.
     *
     * The "Ka xyz" form specifies the ambient reflectivity using CIEXYZ values.
     * "x y z" are the values of the CIEXYZ color space. The "y" and "z" arguments
     * are optional and take on the value of the "x" component if only "x" is
     * specified. The "x y z" values are normally in the range of 0.0 to 1.0 and
     * increase or decrease ambient reflectivity accordingly outside of that
     * range.
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Ka(tokens) {
        this.currentMaterial.ambient = this.parseColor(tokens);
    }
    /**
     * Diffuse Reflectivity
     *
     * Similar to the Ka directive. Simply replace "Ka" with "Kd" and the rules
     * are the same
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Kd(tokens) {
        this.currentMaterial.diffuse = this.parseColor(tokens);
    }
    /**
     * Spectral Reflectivity
     *
     * Similar to the Ka directive. Simply replace "Ks" with "Kd" and the rules
     * are the same
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Ks(tokens) {
        this.currentMaterial.specular = this.parseColor(tokens);
    }
    /**
     * Emissive
     *
     * The amount and color of light emitted by the object.
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Ke(tokens) {
        this.currentMaterial.emissive = this.parseColor(tokens);
    }
    /**
     * Transmission Filter
     *
     * Any light passing through the object is filtered by the transmission
     * filter, which only allows specific colors to pass through. For example, Tf
     * 0 1 0 allows all of the green to pass through and filters out all of the
     * red and blue.
     *
     * Similar to the Ka directive. Simply replace "Ks" with "Tf" and the rules
     * are the same
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Tf(tokens) {
        this.currentMaterial.transmissionFilter = this.parseColor(tokens);
    }
    /**
     * Specifies the dissolve for the current material.
     *
     * Statement: d [-halo] \`factor\`
     *
     * Example: "d 0.5"
     *
     * The factor is the amount this material dissolves into the background. A
     * factor of 1.0 is fully opaque. This is the default when a new material is
     * created. A factor of 0.0 is fully dissolved (completely transparent).
     *
     * Unlike a real transparent material, the dissolve does not depend upon
     * material thickness nor does it have any spectral character. Dissolve works
     * on all illumination models.
     *
     * The dissolve statement allows for an optional "-halo" flag which indicates
     * that a dissolve is dependent on the surface orientation relative to the
     * viewer. For example, a sphere with the following dissolve, "d -halo 0.0",
     * will be fully dissolved at its center and will appear gradually more opaque
     * toward its edge.
     *
     * "factor" is the minimum amount of dissolve applied to the material. The
     * amount of dissolve will vary between 1.0 (fully opaque) and the specified
     * "factor". The formula is:
     *
     *    dissolve = 1.0 - (N*v)(1.0-factor)
     *
     * @param tokens the tokens associated with the directive
     */
    parse_d(tokens) {
        // this ignores the -halo option as I can't find any documentation on what
        // it's supposed to be.
        this.currentMaterial.dissolve = parseFloat(tokens.pop() || "0");
    }
    /**
     * The "illum" statement specifies the illumination model to use in the
     * material. Illumination models are mathematical equations that represent
     * various material lighting and shading effects.
     *
     * The illumination number can be a number from 0 to 10. The following are
     * the list of illumination enumerations and their summaries:
     * 0. Color on and Ambient off
     * 1. Color on and Ambient on
     * 2. Highlight on
     * 3. Reflection on and Ray trace on
     * 4. Transparency: Glass on, Reflection: Ray trace on
     * 5. Reflection: Fresnel on and Ray trace on
     * 6. Transparency: Refraction on, Reflection: Fresnel off and Ray trace on
     * 7. Transparency: Refraction on, Reflection: Fresnel on and Ray trace on
     * 8. Reflection on and Ray trace off
     * 9. Transparency: Glass on, Reflection: Ray trace off
     * 10. Casts shadows onto invisible surfaces
     *
     * Example: "illum 2" to specify the "Highlight on" model
     *
     * @param tokens the tokens associated with the directive
     */
    parse_illum(tokens) {
        this.currentMaterial.illumination = parseInt(tokens[0]);
    }
    /**
     * Optical Density (AKA Index of Refraction)
     *
     * Statement: Ni \`index\`
     *
     * Example: Ni 1.0
     *
     * Specifies the optical density for the surface. \`index\` is the value
     * for the optical density. The values can range from 0.001 to 10.  A value of
     * 1.0 means that light does not bend as it passes through an object.
     * Increasing the optical_density increases the amount of bending. Glass has
     * an index of refraction of about 1.5. Values of less than 1.0 produce
     * bizarre results and are not recommended
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Ni(tokens) {
        this.currentMaterial.refractionIndex = parseFloat(tokens[0]);
    }
    /**
     * Specifies the specular exponent for the current material. This defines the
     * focus of the specular highlight.
     *
     * Statement: Ns \`exponent\`
     *
     * Example: "Ns 250"
     *
     * \`exponent\` is the value for the specular exponent. A high exponent results
     * in a tight, concentrated highlight. Ns Values normally range from 0 to
     * 1000.
     *
     * @param tokens the tokens associated with the directive
     */
    parse_Ns(tokens) {
        this.currentMaterial.specularExponent = parseInt(tokens[0]);
    }
    /**
     * Specifies the sharpness of the reflections from the local reflection map.
     *
     * Statement: sharpness \`value\`
     *
     * Example: "sharpness 100"
     *
     * If a material does not have a local reflection map defined in its material
     * defintions, sharpness will apply to the global reflection map defined in
     * PreView.
     *
     * \`value\` can be a number from 0 to 1000. The default is 60. A high value
     * results in a clear reflection of objects in the reflection map.
     *
     * Tip: sharpness values greater than 100 introduce aliasing effects in
     * flat surfaces that are viewed at a sharp angle.
     *
     * @param tokens the tokens associated with the directive
     */
    parse_sharpness(tokens) {
        this.currentMaterial.sharpness = parseInt(tokens[0]);
    }
    /**
     * Parses the -cc flag and updates the options object with the values.
     *
     * @param values the values passed to the -cc flag
     * @param options the Object of all image options
     */
    parse_cc(values, options) {
        options.colorCorrection = values[0] == "on";
    }
    /**
     * Parses the -blendu flag and updates the options object with the values.
     *
     * @param values the values passed to the -blendu flag
     * @param options the Object of all image options
     */
    parse_blendu(values, options) {
        options.horizontalBlending = values[0] == "on";
    }
    /**
     * Parses the -blendv flag and updates the options object with the values.
     *
     * @param values the values passed to the -blendv flag
     * @param options the Object of all image options
     */
    parse_blendv(values, options) {
        options.verticalBlending = values[0] == "on";
    }
    /**
     * Parses the -boost flag and updates the options object with the values.
     *
     * @param values the values passed to the -boost flag
     * @param options the Object of all image options
     */
    parse_boost(values, options) {
        options.boostMipMapSharpness = parseFloat(values[0]);
    }
    /**
     * Parses the -mm flag and updates the options object with the values.
     *
     * @param values the values passed to the -mm flag
     * @param options the Object of all image options
     */
    parse_mm(values, options) {
        options.modifyTextureMap.brightness = parseFloat(values[0]);
        options.modifyTextureMap.contrast = parseFloat(values[1]);
    }
    /**
     * Parses and sets the -o, -s, and -t  u, v, and w values
     *
     * @param values the values passed to the -o, -s, -t flag
     * @param {Object} option the Object of either the -o, -s, -t option
     * @param {Integer} defaultValue the Object of all image options
     */
    parse_ost(values, option, defaultValue) {
        while (values.length < 3) {
            values.push(defaultValue.toString());
        }
        option.u = parseFloat(values[0]);
        option.v = parseFloat(values[1]);
        option.w = parseFloat(values[2]);
    }
    /**
     * Parses the -o flag and updates the options object with the values.
     *
     * @param values the values passed to the -o flag
     * @param options the Object of all image options
     */
    parse_o(values, options) {
        this.parse_ost(values, options.offset, 0);
    }
    /**
     * Parses the -s flag and updates the options object with the values.
     *
     * @param values the values passed to the -s flag
     * @param options the Object of all image options
     */
    parse_s(values, options) {
        this.parse_ost(values, options.scale, 1);
    }
    /**
     * Parses the -t flag and updates the options object with the values.
     *
     * @param values the values passed to the -t flag
     * @param options the Object of all image options
     */
    parse_t(values, options) {
        this.parse_ost(values, options.turbulence, 0);
    }
    /**
     * Parses the -texres flag and updates the options object with the values.
     *
     * @param values the values passed to the -texres flag
     * @param options the Object of all image options
     */
    parse_texres(values, options) {
        options.textureResolution = parseFloat(values[0]);
    }
    /**
     * Parses the -clamp flag and updates the options object with the values.
     *
     * @param values the values passed to the -clamp flag
     * @param options the Object of all image options
     */
    parse_clamp(values, options) {
        options.clamp = values[0] == "on";
    }
    /**
     * Parses the -bm flag and updates the options object with the values.
     *
     * @param values the values passed to the -bm flag
     * @param options the Object of all image options
     */
    parse_bm(values, options) {
        options.bumpMultiplier = parseFloat(values[0]);
    }
    /**
     * Parses the -imfchan flag and updates the options object with the values.
     *
     * @param values the values passed to the -imfchan flag
     * @param options the Object of all image options
     */
    parse_imfchan(values, options) {
        options.imfChan = values[0];
    }
    /**
     * This only exists for relection maps and denotes the type of reflection.
     *
     * @param values the values passed to the -type flag
     * @param options the Object of all image options
     */
    parse_type(values, options) {
        options.reflectionType = values[0];
    }
    /**
     * Parses the texture's options and returns an options object with the info
     *
     * @param tokens all of the option tokens to pass to the texture
     * @return {Object} a complete object of objects to apply to the texture
     */
    parseOptions(tokens) {
        const options = emptyTextureOptions();
        let option;
        let values;
        const optionsToValues = {};
        tokens.reverse();
        while (tokens.length) {
            // token is guaranteed to exists here, hence the explicit "as"
            const token = tokens.pop();
            if (token.startsWith("-")) {
                option = token.substr(1);
                optionsToValues[option] = [];
            }
            else if (option) {
                optionsToValues[option].push(token);
            }
        }
        for (option in optionsToValues) {
            if (!optionsToValues.hasOwnProperty(option)) {
                continue;
            }
            values = optionsToValues[option];
            const optionMethod = this[\`parse_\${option}\`];
            if (optionMethod) {
                optionMethod.bind(this)(values, options);
            }
        }
        return options;
    }
    /**
     * Parses the given texture map line.
     *
     * @param tokens all of the tokens representing the texture
     * @return a complete object of objects to apply to the texture
     */
    parseMap(tokens) {
        // according to wikipedia:
        // (https://en.wikipedia.org/wiki/Wavefront_.obj_file#Vendor_specific_alterations)
        // there is at least one vendor that places the filename before the options
        // rather than after (which is to spec). All options start with a '-'
        // so if the first token doesn't start with a '-', we're going to assume
        // it's the name of the map file.
        let optionsString;
        let filename = "";
        if (!tokens[0].startsWith("-")) {
            [filename, ...optionsString] = tokens;
        }
        else {
            filename = tokens.pop();
            optionsString = tokens;
        }
        const options = this.parseOptions(optionsString);
        options.filename = filename.replace(/\\\\/g, "/");
        return options;
    }
    /**
     * Parses the ambient map.
     *
     * @param tokens list of tokens for the map_Ka direcive
     */
    parse_map_Ka(tokens) {
        this.currentMaterial.mapAmbient = this.parseMap(tokens);
    }
    /**
     * Parses the diffuse map.
     *
     * @param tokens list of tokens for the map_Kd direcive
     */
    parse_map_Kd(tokens) {
        this.currentMaterial.mapDiffuse = this.parseMap(tokens);
    }
    /**
     * Parses the specular map.
     *
     * @param tokens list of tokens for the map_Ks direcive
     */
    parse_map_Ks(tokens) {
        this.currentMaterial.mapSpecular = this.parseMap(tokens);
    }
    /**
     * Parses the emissive map.
     *
     * @param tokens list of tokens for the map_Ke direcive
     */
    parse_map_Ke(tokens) {
        this.currentMaterial.mapEmissive = this.parseMap(tokens);
    }
    /**
     * Parses the specular exponent map.
     *
     * @param tokens list of tokens for the map_Ns direcive
     */
    parse_map_Ns(tokens) {
        this.currentMaterial.mapSpecularExponent = this.parseMap(tokens);
    }
    /**
     * Parses the dissolve map.
     *
     * @param tokens list of tokens for the map_d direcive
     */
    parse_map_d(tokens) {
        this.currentMaterial.mapDissolve = this.parseMap(tokens);
    }
    /**
     * Parses the anti-aliasing option.
     *
     * @param tokens list of tokens for the map_aat direcive
     */
    parse_map_aat(tokens) {
        this.currentMaterial.antiAliasing = tokens[0] == "on";
    }
    /**
     * Parses the bump map.
     *
     * @param tokens list of tokens for the map_bump direcive
     */
    parse_map_bump(tokens) {
        this.currentMaterial.mapBump = this.parseMap(tokens);
    }
    /**
     * Parses the bump map.
     *
     * @param tokens list of tokens for the bump direcive
     */
    parse_bump(tokens) {
        this.parse_map_bump(tokens);
    }
    /**
     * Parses the disp map.
     *
     * @param tokens list of tokens for the disp direcive
     */
    parse_disp(tokens) {
        this.currentMaterial.mapDisplacement = this.parseMap(tokens);
    }
    /**
     * Parses the decal map.
     *
     * @param tokens list of tokens for the map_decal direcive
     */
    parse_decal(tokens) {
        this.currentMaterial.mapDecal = this.parseMap(tokens);
    }
    /**
     * Parses the refl map.
     *
     * @param tokens list of tokens for the refl direcive
     */
    parse_refl(tokens) {
        this.currentMaterial.mapReflections.push(this.parseMap(tokens));
    }
    /**
     * Parses the MTL file.
     *
     * Iterates line by line parsing each MTL directive.
     *
     * This function expects the first token in the line
     * to be a valid MTL directive. That token is then used
     * to try and run a method on this class. parse_[directive]
     * E.g., the \`newmtl\` directive would try to call the method
     * parse_newmtl. Each parsing function takes in the remaining
     * list of tokens and updates the currentMaterial class with
     * the attributes provided.
     */
    parse() {
        const lines = this.data.split(/\\r?\\n/);
        for (let line of lines) {
            line = line.trim();
            if (!line || line.startsWith("#")) {
                continue;
            }
            const [directive, ...tokens] = line.split(/\\s/);
            const parseMethod = this[\`parse_\${directive}\`];
            if (!parseMethod) {
                console.warn(\`Don't know how to parse the directive: "\${directive}"\`);
                continue;
            }
            // console.log(\`Parsing "\${directive}" with tokens: \${tokens}\`);
            parseMethod.bind(this)(tokens);
        }
        // some cleanup. These don't need to be exposed as public data.
        delete this.data;
        this.currentMaterial = SENTINEL_MATERIAL;
    }
}
function emptyTextureOptions() {
    return {
        colorCorrection: false,
        horizontalBlending: true,
        verticalBlending: true,
        boostMipMapSharpness: 0,
        modifyTextureMap: {
            brightness: 0,
            contrast: 1,
        },
        offset: { u: 0, v: 0, w: 0 },
        scale: { u: 1, v: 1, w: 1 },
        turbulence: { u: 0, v: 0, w: 0 },
        clamp: false,
        textureResolution: null,
        bumpMultiplier: 1,
        imfChan: null,
        filename: "",
    };
}


//# sourceURL=webpack:///./src/material.ts?`)},"./src/mesh.ts":function(module,__webpack_exports__,__webpack_require__){eval(`__webpack_require__.r(__webpack_exports__);
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "default", function() { return Mesh; });
/* harmony import */ var _layout__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./layout */ "./src/layout.ts");

/**
 * The main Mesh class. The constructor will parse through the OBJ file data
 * and collect the vertex, vertex normal, texture, and face information. This
 * information can then be used later on when creating your VBOs. See
 * OBJ.initMeshBuffers for an example of how to use the newly created Mesh
 */
class Mesh {
    /**
     * Create a Mesh
     * @param {String} objectData - a string representation of an OBJ file with
     *     newlines preserved.
     * @param {Object} options - a JS object containing valid options. See class
     *     documentation for options.
     * @param {bool} options.enableWTextureCoord - Texture coordinates can have
     *     an optional "w" coordinate after the u and v coordinates. This extra
     *     value can be used in order to perform fancy transformations on the
     *     textures themselves. Default is to truncate to only the u an v
     *     coordinates. Passing true will provide a default value of 0 in the
     *     event that any or all texture coordinates don't provide a w value.
     *     Always use the textureStride attribute in order to determine the
     *     stride length of the texture coordinates when rendering the element
     *     array.
     * @param {bool} options.calcTangentsAndBitangents - Calculate the tangents
     *     and bitangents when loading of the OBJ is completed. This adds two new
     *     attributes to the Mesh instance: \`tangents\` and \`bitangents\`.
     */
    constructor(objectData, options) {
        this.name = "";
        this.indicesPerMaterial = [];
        this.materialsByIndex = {};
        this.tangents = [];
        this.bitangents = [];
        options = options || {};
        options.materials = options.materials || {};
        options.enableWTextureCoord = !!options.enableWTextureCoord;
        // the list of unique vertex, normal, texture, attributes
        this.vertexNormals = [];
        this.textures = [];
        // the indicies to draw the faces
        this.indices = [];
        this.textureStride = options.enableWTextureCoord ? 3 : 2;
        /*
        The OBJ file format does a sort of compression when saving a model in a
        program like Blender. There are at least 3 sections (4 including textures)
        within the file. Each line in a section begins with the same string:
          * 'v': indicates vertex section
          * 'vn': indicates vertex normal section
          * 'f': indicates the faces section
          * 'vt': indicates vertex texture section (if textures were used on the model)
        Each of the above sections (except for the faces section) is a list/set of
        unique vertices.

        Each line of the faces section contains a list of
        (vertex, [texture], normal) groups.

        **Note:** The following documentation will use a capital "V" Vertex to
        denote the above (vertex, [texture], normal) groups whereas a lowercase
        "v" vertex is used to denote an X, Y, Z coordinate.

        Some examples:
            // the texture index is optional, both formats are possible for models
            // without a texture applied
            f 1/25 18/46 12/31
            f 1//25 18//46 12//31

            // A 3 vertex face with texture indices
            f 16/92/11 14/101/22 1/69/1

            // A 4 vertex face
            f 16/92/11 40/109/40 38/114/38 14/101/22

        The first two lines are examples of a 3 vertex face without a texture applied.
        The second is an example of a 3 vertex face with a texture applied.
        The third is an example of a 4 vertex face. Note: a face can contain N
        number of vertices.

        Each number that appears in one of the groups is a 1-based index
        corresponding to an item from the other sections (meaning that indexing
        starts at one and *not* zero).

        For example:
            \`f 16/92/11\` is saying to
              - take the 16th element from the [v] vertex array
              - take the 92nd element from the [vt] texture array
              - take the 11th element from the [vn] normal array
            and together they make a unique vertex.
        Using all 3+ unique Vertices from the face line will produce a polygon.

        Now, you could just go through the OBJ file and create a new vertex for
        each face line and WebGL will draw what appears to be the same model.
        However, vertices will be overlapped and duplicated all over the place.

        Consider a cube in 3D space centered about the origin and each side is
        2 units long. The front face (with the positive Z-axis pointing towards
        you) would have a Top Right vertex (looking orthogonal to its normal)
        mapped at (1,1,1) The right face would have a Top Left vertex (looking
        orthogonal to its normal) at (1,1,1) and the top face would have a Bottom
        Right vertex (looking orthogonal to its normal) at (1,1,1). Each face
        has a vertex at the same coordinates, however, three distinct vertices
        will be drawn at the same spot.

        To solve the issue of duplicate Vertices (the \`(vertex, [texture], normal)\`
        groups), while iterating through the face lines, when a group is encountered
        the whole group string ('16/92/11') is checked to see if it exists in the
        packed.hashindices object, and if it doesn't, the indices it specifies
        are used to look up each attribute in the corresponding attribute arrays
        already created. The values are then copied to the corresponding unpacked
        array (flattened to play nice with WebGL's ELEMENT_ARRAY_BUFFER indexing),
        the group string is added to the hashindices set and the current unpacked
        index is used as this hashindices value so that the group of elements can
        be reused. The unpacked index is incremented. If the group string already
        exists in the hashindices object, its corresponding value is the index of
        that group and is appended to the unpacked indices array.
       */
        const verts = [];
        const vertNormals = [];
        const textures = [];
        const materialNamesByIndex = [];
        const materialIndicesByName = {};
        // keep track of what material we've seen last
        let currentMaterialIndex = -1;
        let currentObjectByMaterialIndex = 0;
        // unpacking stuff
        const unpacked = {
            verts: [],
            norms: [],
            textures: [],
            hashindices: {},
            indices: [[]],
            materialIndices: [],
            index: 0,
        };
        const VERTEX_RE = /^v\\s/;
        const NORMAL_RE = /^vn\\s/;
        const TEXTURE_RE = /^vt\\s/;
        const FACE_RE = /^f\\s/;
        const WHITESPACE_RE = /\\s+/;
        const USE_MATERIAL_RE = /^usemtl/;
        // array of lines separated by the newline
        const lines = objectData.split("\\n");
        for (let line of lines) {
            line = line.trim();
            if (!line || line.startsWith("#")) {
                continue;
            }
            const elements = line.split(WHITESPACE_RE);
            elements.shift();
            if (VERTEX_RE.test(line)) {
                // if this is a vertex
                verts.push(...elements);
            }
            else if (NORMAL_RE.test(line)) {
                // if this is a vertex normal
                vertNormals.push(...elements);
            }
            else if (TEXTURE_RE.test(line)) {
                let coords = elements;
                // by default, the loader will only look at the U and V
                // coordinates of the vt declaration. So, this truncates the
                // elements to only those 2 values. If W texture coordinate
                // support is enabled, then the texture coordinate is
                // expected to have three values in it.
                if (elements.length > 2 && !options.enableWTextureCoord) {
                    coords = elements.slice(0, 2);
                }
                else if (elements.length === 2 && options.enableWTextureCoord) {
                    // If for some reason W texture coordinate support is enabled
                    // and only the U and V coordinates are given, then we supply
                    // the default value of 0 so that the stride length is correct
                    // when the textures are unpacked below.
                    coords.push("0");
                }
                textures.push(...coords);
            }
            else if (USE_MATERIAL_RE.test(line)) {
                const materialName = elements[0];
                // check to see if we've ever seen it before
                if (!(materialName in materialIndicesByName)) {
                    // new material we've never seen
                    materialNamesByIndex.push(materialName);
                    materialIndicesByName[materialName] = materialNamesByIndex.length - 1;
                    // push new array into indices
                    // already contains an array at index zero, don't add
                    if (materialIndicesByName[materialName] > 0) {
                        unpacked.indices.push([]);
                    }
                }
                // keep track of the current material index
                currentMaterialIndex = materialIndicesByName[materialName];
                // update current index array
                currentObjectByMaterialIndex = currentMaterialIndex;
            }
            else if (FACE_RE.test(line)) {
                // if this is a face
                /*
                split this face into an array of Vertex groups
                for example:
                   f 16/92/11 14/101/22 1/69/1
                becomes:
                  ['16/92/11', '14/101/22', '1/69/1'];
                */
                const triangles = triangulate(elements);
                for (const triangle of triangles) {
                    for (let j = 0, eleLen = triangle.length; j < eleLen; j++) {
                        const hash = triangle[j] + "," + currentMaterialIndex;
                        if (hash in unpacked.hashindices) {
                            unpacked.indices[currentObjectByMaterialIndex].push(unpacked.hashindices[hash]);
                        }
                        else {
                            /*
                        Each element of the face line array is a Vertex which has its
                        attributes delimited by a forward slash. This will separate
                        each attribute into another array:
                            '19/92/11'
                        becomes:
                            Vertex = ['19', '92', '11'];
                        where
                            Vertex[0] is the vertex index
                            Vertex[1] is the texture index
                            Vertex[2] is the normal index
                         Think of faces having Vertices which are comprised of the
                         attributes location (v), texture (vt), and normal (vn).
                         */
                            const vertex = triangle[j].split("/");
                            // it's possible for faces to only specify the vertex
                            // and the normal. In this case, vertex will only have
                            // a length of 2 and not 3 and the normal will be the
                            // second item in the list with an index of 1.
                            const normalIndex = vertex.length - 1;
                            /*
                         The verts, textures, and vertNormals arrays each contain a
                         flattend array of coordinates.

                         Because it gets confusing by referring to Vertex and then
                         vertex (both are different in my descriptions) I will explain
                         what's going on using the vertexNormals array:

                         vertex[2] will contain the one-based index of the vertexNormals
                         section (vn). One is subtracted from this index number to play
                         nice with javascript's zero-based array indexing.

                         Because vertexNormal is a flattened array of x, y, z values,
                         simple pointer arithmetic is used to skip to the start of the
                         vertexNormal, then the offset is added to get the correct
                         component: +0 is x, +1 is y, +2 is z.

                         This same process is repeated for verts and textures.
                         */
                            // Vertex position
                            unpacked.verts.push(+verts[(+vertex[0] - 1) * 3 + 0]);
                            unpacked.verts.push(+verts[(+vertex[0] - 1) * 3 + 1]);
                            unpacked.verts.push(+verts[(+vertex[0] - 1) * 3 + 2]);
                            // Vertex textures
                            if (textures.length) {
                                const stride = options.enableWTextureCoord ? 3 : 2;
                                unpacked.textures.push(+textures[(+vertex[1] - 1) * stride + 0]);
                                unpacked.textures.push(+textures[(+vertex[1] - 1) * stride + 1]);
                                if (options.enableWTextureCoord) {
                                    unpacked.textures.push(+textures[(+vertex[1] - 1) * stride + 2]);
                                }
                            }
                            // Vertex normals
                            unpacked.norms.push(+vertNormals[(+vertex[normalIndex] - 1) * 3 + 0]);
                            unpacked.norms.push(+vertNormals[(+vertex[normalIndex] - 1) * 3 + 1]);
                            unpacked.norms.push(+vertNormals[(+vertex[normalIndex] - 1) * 3 + 2]);
                            // Vertex material indices
                            unpacked.materialIndices.push(currentMaterialIndex);
                            // add the newly created Vertex to the list of indices
                            unpacked.hashindices[hash] = unpacked.index;
                            unpacked.indices[currentObjectByMaterialIndex].push(unpacked.hashindices[hash]);
                            // increment the counter
                            unpacked.index += 1;
                        }
                    }
                }
            }
        }
        this.vertices = unpacked.verts;
        this.vertexNormals = unpacked.norms;
        this.textures = unpacked.textures;
        this.vertexMaterialIndices = unpacked.materialIndices;
        this.indices = unpacked.indices[currentObjectByMaterialIndex];
        this.indicesPerMaterial = unpacked.indices;
        this.materialNames = materialNamesByIndex;
        this.materialIndices = materialIndicesByName;
        this.materialsByIndex = {};
        if (options.calcTangentsAndBitangents) {
            this.calculateTangentsAndBitangents();
        }
    }
    /**
     * Calculates the tangents and bitangents of the mesh that forms an orthogonal basis together with the
     * normal in the direction of the texture coordinates. These are useful for setting up the TBN matrix
     * when distorting the normals through normal maps.
     * Method derived from: http://www.opengl-tutorial.org/intermediate-tutorials/tutorial-13-normal-mapping/
     *
     * This method requires the normals and texture coordinates to be parsed and set up correctly.
     * Adds the tangents and bitangents as members of the class instance.
     */
    calculateTangentsAndBitangents() {
        console.assert(!!(this.vertices &&
            this.vertices.length &&
            this.vertexNormals &&
            this.vertexNormals.length &&
            this.textures &&
            this.textures.length), "Missing attributes for calculating tangents and bitangents");
        const unpacked = {
            tangents: [...new Array(this.vertices.length)].map(_ => 0),
            bitangents: [...new Array(this.vertices.length)].map(_ => 0),
        };
        // Loop through all faces in the whole mesh
        const indices = this.indices;
        const vertices = this.vertices;
        const normals = this.vertexNormals;
        const uvs = this.textures;
        for (let i = 0; i < indices.length; i += 3) {
            const i0 = indices[i + 0];
            const i1 = indices[i + 1];
            const i2 = indices[i + 2];
            const x_v0 = vertices[i0 * 3 + 0];
            const y_v0 = vertices[i0 * 3 + 1];
            const z_v0 = vertices[i0 * 3 + 2];
            const x_uv0 = uvs[i0 * 2 + 0];
            const y_uv0 = uvs[i0 * 2 + 1];
            const x_v1 = vertices[i1 * 3 + 0];
            const y_v1 = vertices[i1 * 3 + 1];
            const z_v1 = vertices[i1 * 3 + 2];
            const x_uv1 = uvs[i1 * 2 + 0];
            const y_uv1 = uvs[i1 * 2 + 1];
            const x_v2 = vertices[i2 * 3 + 0];
            const y_v2 = vertices[i2 * 3 + 1];
            const z_v2 = vertices[i2 * 3 + 2];
            const x_uv2 = uvs[i2 * 2 + 0];
            const y_uv2 = uvs[i2 * 2 + 1];
            const x_deltaPos1 = x_v1 - x_v0;
            const y_deltaPos1 = y_v1 - y_v0;
            const z_deltaPos1 = z_v1 - z_v0;
            const x_deltaPos2 = x_v2 - x_v0;
            const y_deltaPos2 = y_v2 - y_v0;
            const z_deltaPos2 = z_v2 - z_v0;
            const x_uvDeltaPos1 = x_uv1 - x_uv0;
            const y_uvDeltaPos1 = y_uv1 - y_uv0;
            const x_uvDeltaPos2 = x_uv2 - x_uv0;
            const y_uvDeltaPos2 = y_uv2 - y_uv0;
            const rInv = x_uvDeltaPos1 * y_uvDeltaPos2 - y_uvDeltaPos1 * x_uvDeltaPos2;
            const r = 1.0 / Math.abs(rInv < 0.0001 ? 1.0 : rInv);
            // Tangent
            const x_tangent = (x_deltaPos1 * y_uvDeltaPos2 - x_deltaPos2 * y_uvDeltaPos1) * r;
            const y_tangent = (y_deltaPos1 * y_uvDeltaPos2 - y_deltaPos2 * y_uvDeltaPos1) * r;
            const z_tangent = (z_deltaPos1 * y_uvDeltaPos2 - z_deltaPos2 * y_uvDeltaPos1) * r;
            // Bitangent
            const x_bitangent = (x_deltaPos2 * x_uvDeltaPos1 - x_deltaPos1 * x_uvDeltaPos2) * r;
            const y_bitangent = (y_deltaPos2 * x_uvDeltaPos1 - y_deltaPos1 * x_uvDeltaPos2) * r;
            const z_bitangent = (z_deltaPos2 * x_uvDeltaPos1 - z_deltaPos1 * x_uvDeltaPos2) * r;
            // Gram-Schmidt orthogonalize
            //t = glm::normalize(t - n * glm:: dot(n, t));
            const x_n0 = normals[i0 * 3 + 0];
            const y_n0 = normals[i0 * 3 + 1];
            const z_n0 = normals[i0 * 3 + 2];
            const x_n1 = normals[i1 * 3 + 0];
            const y_n1 = normals[i1 * 3 + 1];
            const z_n1 = normals[i1 * 3 + 2];
            const x_n2 = normals[i2 * 3 + 0];
            const y_n2 = normals[i2 * 3 + 1];
            const z_n2 = normals[i2 * 3 + 2];
            // Tangent
            const n0_dot_t = x_tangent * x_n0 + y_tangent * y_n0 + z_tangent * z_n0;
            const n1_dot_t = x_tangent * x_n1 + y_tangent * y_n1 + z_tangent * z_n1;
            const n2_dot_t = x_tangent * x_n2 + y_tangent * y_n2 + z_tangent * z_n2;
            const x_resTangent0 = x_tangent - x_n0 * n0_dot_t;
            const y_resTangent0 = y_tangent - y_n0 * n0_dot_t;
            const z_resTangent0 = z_tangent - z_n0 * n0_dot_t;
            const x_resTangent1 = x_tangent - x_n1 * n1_dot_t;
            const y_resTangent1 = y_tangent - y_n1 * n1_dot_t;
            const z_resTangent1 = z_tangent - z_n1 * n1_dot_t;
            const x_resTangent2 = x_tangent - x_n2 * n2_dot_t;
            const y_resTangent2 = y_tangent - y_n2 * n2_dot_t;
            const z_resTangent2 = z_tangent - z_n2 * n2_dot_t;
            const magTangent0 = Math.sqrt(x_resTangent0 * x_resTangent0 + y_resTangent0 * y_resTangent0 + z_resTangent0 * z_resTangent0);
            const magTangent1 = Math.sqrt(x_resTangent1 * x_resTangent1 + y_resTangent1 * y_resTangent1 + z_resTangent1 * z_resTangent1);
            const magTangent2 = Math.sqrt(x_resTangent2 * x_resTangent2 + y_resTangent2 * y_resTangent2 + z_resTangent2 * z_resTangent2);
            // Bitangent
            const n0_dot_bt = x_bitangent * x_n0 + y_bitangent * y_n0 + z_bitangent * z_n0;
            const n1_dot_bt = x_bitangent * x_n1 + y_bitangent * y_n1 + z_bitangent * z_n1;
            const n2_dot_bt = x_bitangent * x_n2 + y_bitangent * y_n2 + z_bitangent * z_n2;
            const x_resBitangent0 = x_bitangent - x_n0 * n0_dot_bt;
            const y_resBitangent0 = y_bitangent - y_n0 * n0_dot_bt;
            const z_resBitangent0 = z_bitangent - z_n0 * n0_dot_bt;
            const x_resBitangent1 = x_bitangent - x_n1 * n1_dot_bt;
            const y_resBitangent1 = y_bitangent - y_n1 * n1_dot_bt;
            const z_resBitangent1 = z_bitangent - z_n1 * n1_dot_bt;
            const x_resBitangent2 = x_bitangent - x_n2 * n2_dot_bt;
            const y_resBitangent2 = y_bitangent - y_n2 * n2_dot_bt;
            const z_resBitangent2 = z_bitangent - z_n2 * n2_dot_bt;
            const magBitangent0 = Math.sqrt(x_resBitangent0 * x_resBitangent0 +
                y_resBitangent0 * y_resBitangent0 +
                z_resBitangent0 * z_resBitangent0);
            const magBitangent1 = Math.sqrt(x_resBitangent1 * x_resBitangent1 +
                y_resBitangent1 * y_resBitangent1 +
                z_resBitangent1 * z_resBitangent1);
            const magBitangent2 = Math.sqrt(x_resBitangent2 * x_resBitangent2 +
                y_resBitangent2 * y_resBitangent2 +
                z_resBitangent2 * z_resBitangent2);
            unpacked.tangents[i0 * 3 + 0] += x_resTangent0 / magTangent0;
            unpacked.tangents[i0 * 3 + 1] += y_resTangent0 / magTangent0;
            unpacked.tangents[i0 * 3 + 2] += z_resTangent0 / magTangent0;
            unpacked.tangents[i1 * 3 + 0] += x_resTangent1 / magTangent1;
            unpacked.tangents[i1 * 3 + 1] += y_resTangent1 / magTangent1;
            unpacked.tangents[i1 * 3 + 2] += z_resTangent1 / magTangent1;
            unpacked.tangents[i2 * 3 + 0] += x_resTangent2 / magTangent2;
            unpacked.tangents[i2 * 3 + 1] += y_resTangent2 / magTangent2;
            unpacked.tangents[i2 * 3 + 2] += z_resTangent2 / magTangent2;
            unpacked.bitangents[i0 * 3 + 0] += x_resBitangent0 / magBitangent0;
            unpacked.bitangents[i0 * 3 + 1] += y_resBitangent0 / magBitangent0;
            unpacked.bitangents[i0 * 3 + 2] += z_resBitangent0 / magBitangent0;
            unpacked.bitangents[i1 * 3 + 0] += x_resBitangent1 / magBitangent1;
            unpacked.bitangents[i1 * 3 + 1] += y_resBitangent1 / magBitangent1;
            unpacked.bitangents[i1 * 3 + 2] += z_resBitangent1 / magBitangent1;
            unpacked.bitangents[i2 * 3 + 0] += x_resBitangent2 / magBitangent2;
            unpacked.bitangents[i2 * 3 + 1] += y_resBitangent2 / magBitangent2;
            unpacked.bitangents[i2 * 3 + 2] += z_resBitangent2 / magBitangent2;
            // TODO: check handedness
        }
        this.tangents = unpacked.tangents;
        this.bitangents = unpacked.bitangents;
    }
    /**
     * @param layout - A {@link Layout} object that describes the
     * desired memory layout of the generated buffer
     * @return The packed array in the ... TODO
     */
    makeBufferData(layout) {
        const numItems = this.vertices.length / 3;
        const buffer = new ArrayBuffer(layout.stride * numItems);
        buffer.numItems = numItems;
        const dataView = new DataView(buffer);
        for (let i = 0, vertexOffset = 0; i < numItems; i++) {
            vertexOffset = i * layout.stride;
            // copy in the vertex data in the order and format given by the
            // layout param
            for (const attribute of layout.attributes) {
                const offset = vertexOffset + layout.attributeMap[attribute.key].offset;
                switch (attribute.key) {
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].POSITION.key:
                        dataView.setFloat32(offset, this.vertices[i * 3], true);
                        dataView.setFloat32(offset + 4, this.vertices[i * 3 + 1], true);
                        dataView.setFloat32(offset + 8, this.vertices[i * 3 + 2], true);
                        break;
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].UV.key:
                        dataView.setFloat32(offset, this.textures[i * 2], true);
                        dataView.setFloat32(offset + 4, this.textures[i * 2 + 1], true);
                        break;
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].NORMAL.key:
                        dataView.setFloat32(offset, this.vertexNormals[i * 3], true);
                        dataView.setFloat32(offset + 4, this.vertexNormals[i * 3 + 1], true);
                        dataView.setFloat32(offset + 8, this.vertexNormals[i * 3 + 2], true);
                        break;
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].MATERIAL_INDEX.key:
                        dataView.setInt16(offset, this.vertexMaterialIndices[i], true);
                        break;
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].AMBIENT.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.ambient[0], true);
                        dataView.setFloat32(offset + 4, material.ambient[1], true);
                        dataView.setFloat32(offset + 8, material.ambient[2], true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].DIFFUSE.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.diffuse[0], true);
                        dataView.setFloat32(offset + 4, material.diffuse[1], true);
                        dataView.setFloat32(offset + 8, material.diffuse[2], true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].SPECULAR.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.specular[0], true);
                        dataView.setFloat32(offset + 4, material.specular[1], true);
                        dataView.setFloat32(offset + 8, material.specular[2], true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].SPECULAR_EXPONENT.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.specularExponent, true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].EMISSIVE.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.emissive[0], true);
                        dataView.setFloat32(offset + 4, material.emissive[1], true);
                        dataView.setFloat32(offset + 8, material.emissive[2], true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].TRANSMISSION_FILTER.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.transmissionFilter[0], true);
                        dataView.setFloat32(offset + 4, material.transmissionFilter[1], true);
                        dataView.setFloat32(offset + 8, material.transmissionFilter[2], true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].DISSOLVE.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.dissolve, true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].ILLUMINATION.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setInt16(offset, material.illumination, true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].REFRACTION_INDEX.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.refractionIndex, true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].SHARPNESS.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setFloat32(offset, material.sharpness, true);
                        break;
                    }
                    case _layout__WEBPACK_IMPORTED_MODULE_0__["Layout"].ANTI_ALIASING.key: {
                        const materialIndex = this.vertexMaterialIndices[i];
                        const material = this.materialsByIndex[materialIndex];
                        if (!material) {
                            console.warn('Material "' +
                                this.materialNames[materialIndex] +
                                '" not found in mesh. Did you forget to call addMaterialLibrary(...)?"');
                            break;
                        }
                        dataView.setInt16(offset, material.antiAliasing ? 1 : 0, true);
                        break;
                    }
                }
            }
        }
        return buffer;
    }
    makeIndexBufferData() {
        const buffer = new Uint16Array(this.indices);
        buffer.numItems = this.indices.length;
        return buffer;
    }
    makeIndexBufferDataForMaterials(...materialIndices) {
        const indices = new Array().concat(...materialIndices.map(mtlIdx => this.indicesPerMaterial[mtlIdx]));
        const buffer = new Uint16Array(indices);
        buffer.numItems = indices.length;
        return buffer;
    }
    addMaterialLibrary(mtl) {
        for (const name in mtl.materials) {
            if (!(name in this.materialIndices)) {
                // This material is not referenced by the mesh
                continue;
            }
            const material = mtl.materials[name];
            // Find the material index for this material
            const materialIndex = this.materialIndices[material.name];
            // Put the material into the materialsByIndex object at the right
            // spot as determined when the obj file was parsed
            this.materialsByIndex[materialIndex] = material;
        }
    }
}
function* triangulate(elements) {
    if (elements.length <= 3) {
        yield elements;
    }
    else if (elements.length === 4) {
        yield [elements[0], elements[1], elements[2]];
        yield [elements[2], elements[3], elements[0]];
    }
    else {
        for (let i = 1; i < elements.length - 1; i++) {
            yield [elements[0], elements[i], elements[i + 1]];
        }
    }
}


//# sourceURL=webpack:///./src/mesh.ts?`)},"./src/utils.ts":function(module,__webpack_exports__,__webpack_require__){eval(`__webpack_require__.r(__webpack_exports__);
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "downloadModels", function() { return downloadModels; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "downloadMeshes", function() { return downloadMeshes; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "initMeshBuffers", function() { return initMeshBuffers; });
/* harmony export (binding) */ __webpack_require__.d(__webpack_exports__, "deleteMeshBuffers", function() { return deleteMeshBuffers; });
/* harmony import */ var _mesh__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./mesh */ "./src/mesh.ts");
/* harmony import */ var _material__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./material */ "./src/material.ts");


function downloadMtlTextures(mtl, root) {
    const mapAttributes = [
        "mapDiffuse",
        "mapAmbient",
        "mapSpecular",
        "mapDissolve",
        "mapBump",
        "mapDisplacement",
        "mapDecal",
        "mapEmissive",
    ];
    if (!root.endsWith("/")) {
        root += "/";
    }
    const textures = [];
    for (const materialName in mtl.materials) {
        if (!mtl.materials.hasOwnProperty(materialName)) {
            continue;
        }
        const material = mtl.materials[materialName];
        for (const attr of mapAttributes) {
            const mapData = material[attr];
            if (!mapData || !mapData.filename) {
                continue;
            }
            const url = root + mapData.filename;
            textures.push(fetch(url)
                .then(response => {
                if (!response.ok) {
                    throw new Error();
                }
                return response.blob();
            })
                .then(function (data) {
                const image = new Image();
                image.src = URL.createObjectURL(data);
                mapData.texture = image;
                return new Promise(resolve => (image.onload = resolve));
            })
                .catch(() => {
                console.error(\`Unable to download texture: \${url}\`);
            }));
        }
    }
    return Promise.all(textures);
}
function getMtl(modelOptions) {
    if (!(typeof modelOptions.mtl === "string")) {
        return modelOptions.obj.replace(/\\.obj$/, ".mtl");
    }
    return modelOptions.mtl;
}
/**
 * Accepts a list of model request objects and returns a Promise that
 * resolves when all models have been downloaded and parsed.
 *
 * The list of model objects follow this interface:
 * {
 *  obj: 'path/to/model.obj',
 *  mtl: true | 'path/to/model.mtl',
 *  downloadMtlTextures: true | false
 *  mtlTextureRoot: '/models/suzanne/maps'
 *  name: 'suzanne'
 * }
 *
 * The \`obj\` attribute is required and should be the path to the
 * model's .obj file relative to the current repo (absolute URLs are
 * suggested).
 *
 * The \`mtl\` attribute is optional and can either be a boolean or
 * a path to the model's .mtl file relative to the current URL. If
 * the value is \`true\`, then the path and basename given for the \`obj\`
 * attribute is used replacing the .obj suffix for .mtl
 * E.g.: {obj: 'models/foo.obj', mtl: true} would search for 'models/foo.mtl'
 *
 * The \`name\` attribute is optional and is a human friendly name to be
 * included with the parsed OBJ and MTL files. If not given, the base .obj
 * filename will be used.
 *
 * The \`downloadMtlTextures\` attribute is a flag for automatically downloading
 * any images found in the MTL file and attaching them to each Material
 * created from that file. For example, if material.mapDiffuse is set (there
 * was data in the MTL file), then material.mapDiffuse.texture will contain
 * the downloaded image. This option defaults to \`true\`. By default, the MTL's
 * URL will be used to determine the location of the images.
 *
 * The \`mtlTextureRoot\` attribute is optional and should point to the location
 * on the server that this MTL's texture files are located. The default is to
 * use the MTL file's location.
 *
 * @returns {Promise} the result of downloading the given list of models. The
 * promise will resolve with an object whose keys are the names of the models
 * and the value is its Mesh object. Each Mesh object will automatically
 * have its addMaterialLibrary() method called to set the given MTL data (if given).
 */
function downloadModels(models) {
    const finished = [];
    for (const model of models) {
        if (!model.obj) {
            throw new Error('"obj" attribute of model object not set. The .obj file is required to be set ' +
                "in order to use downloadModels()");
        }
        const options = {
            indicesPerMaterial: !!model.indicesPerMaterial,
            calcTangentsAndBitangents: !!model.calcTangentsAndBitangents,
        };
        // if the name is not provided, dervive it from the given OBJ
        let name = model.name;
        if (!name) {
            const parts = model.obj.split("/");
            name = parts[parts.length - 1].replace(".obj", "");
        }
        const namePromise = Promise.resolve(name);
        const meshPromise = fetch(model.obj)
            .then(response => response.text())
            .then(data => {
            return new _mesh__WEBPACK_IMPORTED_MODULE_0__["default"](data, options);
        });
        let mtlPromise;
        // Download MaterialLibrary file?
        if (model.mtl) {
            const mtl = getMtl(model);
            mtlPromise = fetch(mtl)
                .then(response => response.text())
                .then((data) => {
                const material = new _material__WEBPACK_IMPORTED_MODULE_1__["MaterialLibrary"](data);
                if (model.downloadMtlTextures !== false) {
                    let root = model.mtlTextureRoot;
                    if (!root) {
                        // get the directory of the MTL file as default
                        root = mtl.substr(0, mtl.lastIndexOf("/"));
                    }
                    // downloadMtlTextures returns a Promise that
                    // is resolved once all of the images it
                    // contains are downloaded. These are then
                    // attached to the map data objects
                    return Promise.all([Promise.resolve(material), downloadMtlTextures(material, root)]);
                }
                return Promise.all([Promise.resolve(material), undefined]);
            })
                .then((value) => {
                return value[0];
            });
        }
        const parsed = [namePromise, meshPromise, mtlPromise];
        finished.push(Promise.all(parsed));
    }
    return Promise.all(finished).then(ms => {
        // the "finished" promise is a list of name, Mesh instance,
        // and MaterialLibary instance. This unpacks and returns an
        // object mapping name to Mesh (Mesh points to MTL).
        const models = {};
        for (const model of ms) {
            const [name, mesh, mtl] = model;
            mesh.name = name;
            if (mtl) {
                mesh.addMaterialLibrary(mtl);
            }
            models[name] = mesh;
        }
        return models;
    });
}
/**
 * Takes in an object of \`mesh_name\`, \`'/url/to/OBJ/file'\` pairs and a callback
 * function. Each OBJ file will be ajaxed in and automatically converted to
 * an OBJ.Mesh. When all files have successfully downloaded the callback
 * function provided will be called and passed in an object containing
 * the newly created meshes.
 *
 * **Note:** In order to use this function as a way to download meshes, a
 * webserver of some sort must be used.
 *
 * @param {Object} nameAndAttrs an object where the key is the name of the mesh and the value is the url to that mesh's OBJ file
 *
 * @param {Function} completionCallback should contain a function that will take one parameter: an object array where the keys will be the unique object name and the value will be a Mesh object
 *
 * @param {Object} meshes In case other meshes are loaded separately or if a previously declared variable is desired to be used, pass in a (possibly empty) json object of the pattern: { '<mesh_name>': OBJ.Mesh }
 *
 */
function downloadMeshes(nameAndURLs, completionCallback, meshes) {
    if (meshes === undefined) {
        meshes = {};
    }
    const completed = [];
    for (const mesh_name in nameAndURLs) {
        if (!nameAndURLs.hasOwnProperty(mesh_name)) {
            continue;
        }
        const url = nameAndURLs[mesh_name];
        completed.push(fetch(url)
            .then(response => response.text())
            .then(data => {
            return [mesh_name, new _mesh__WEBPACK_IMPORTED_MODULE_0__["default"](data)];
        }));
    }
    Promise.all(completed).then(ms => {
        for (const [name, mesh] of ms) {
            meshes[name] = mesh;
        }
        return completionCallback(meshes);
    });
}
function _buildBuffer(gl, type, data, itemSize) {
    const buffer = gl.createBuffer();
    const arrayView = type === gl.ARRAY_BUFFER ? Float32Array : Uint16Array;
    gl.bindBuffer(type, buffer);
    gl.bufferData(type, new arrayView(data), gl.STATIC_DRAW);
    buffer.itemSize = itemSize;
    buffer.numItems = data.length / itemSize;
    return buffer;
}
/**
 * Takes in the WebGL context and a Mesh, then creates and appends the buffers
 * to the mesh object as attributes.
 *
 * @param {WebGLRenderingContext} gl the \`canvas.getContext('webgl')\` context instance
 * @param {Mesh} mesh a single \`OBJ.Mesh\` instance
 *
 * The newly created mesh attributes are:
 *
 * Attrbute | Description
 * :--- | ---
 * **normalBuffer**       |contains the model&#39;s Vertex Normals
 * normalBuffer.itemSize  |set to 3 items
 * normalBuffer.numItems  |the total number of vertex normals
 * |
 * **textureBuffer**      |contains the model&#39;s Texture Coordinates
 * textureBuffer.itemSize |set to 2 items
 * textureBuffer.numItems |the number of texture coordinates
 * |
 * **vertexBuffer**       |contains the model&#39;s Vertex Position Coordinates (does not include w)
 * vertexBuffer.itemSize  |set to 3 items
 * vertexBuffer.numItems  |the total number of vertices
 * |
 * **indexBuffer**        |contains the indices of the faces
 * indexBuffer.itemSize   |is set to 1
 * indexBuffer.numItems   |the total number of indices
 *
 * A simple example (a lot of steps are missing, so don't copy and paste):
 *
 *     const gl   = canvas.getContext('webgl'),
 *         mesh = OBJ.Mesh(obj_file_data);
 *     // compile the shaders and create a shader program
 *     const shaderProgram = gl.createProgram();
 *     // compilation stuff here
 *     ...
 *     // make sure you have vertex, vertex normal, and texture coordinate
 *     // attributes located in your shaders and attach them to the shader program
 *     shaderProgram.vertexPositionAttribute = gl.getAttribLocation(shaderProgram, "aVertexPosition");
 *     gl.enableVertexAttribArray(shaderProgram.vertexPositionAttribute);
 *
 *     shaderProgram.vertexNormalAttribute = gl.getAttribLocation(shaderProgram, "aVertexNormal");
 *     gl.enableVertexAttribArray(shaderProgram.vertexNormalAttribute);
 *
 *     shaderProgram.textureCoordAttribute = gl.getAttribLocation(shaderProgram, "aTextureCoord");
 *     gl.enableVertexAttribArray(shaderProgram.textureCoordAttribute);
 *
 *     // create and initialize the vertex, vertex normal, and texture coordinate buffers
 *     // and save on to the mesh object
 *     OBJ.initMeshBuffers(gl, mesh);
 *
 *     // now to render the mesh
 *     gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
 *     gl.vertexAttribPointer(shaderProgram.vertexPositionAttribute, mesh.vertexBuffer.itemSize, gl.FLOAT, false, 0, 0);
 *     // it's possible that the mesh doesn't contain
 *     // any texture coordinates (e.g. suzanne.obj in the development branch).
 *     // in this case, the texture vertexAttribArray will need to be disabled
 *     // before the call to drawElements
 *     if(!mesh.textures.length){
 *       gl.disableVertexAttribArray(shaderProgram.textureCoordAttribute);
 *     }
 *     else{
 *       // if the texture vertexAttribArray has been previously
 *       // disabled, then it needs to be re-enabled
 *       gl.enableVertexAttribArray(shaderProgram.textureCoordAttribute);
 *       gl.bindBuffer(gl.ARRAY_BUFFER, mesh.textureBuffer);
 *       gl.vertexAttribPointer(shaderProgram.textureCoordAttribute, mesh.textureBuffer.itemSize, gl.FLOAT, false, 0, 0);
 *     }
 *
 *     gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuffer);
 *     gl.vertexAttribPointer(shaderProgram.vertexNormalAttribute, mesh.normalBuffer.itemSize, gl.FLOAT, false, 0, 0);
 *
 *     gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.mesh.indexBuffer);
 *     gl.drawElements(gl.TRIANGLES, model.mesh.indexBuffer.numItems, gl.UNSIGNED_SHORT, 0);
 */
function initMeshBuffers(gl, mesh) {
    mesh.normalBuffer = _buildBuffer(gl, gl.ARRAY_BUFFER, mesh.vertexNormals, 3);
    mesh.textureBuffer = _buildBuffer(gl, gl.ARRAY_BUFFER, mesh.textures, mesh.textureStride);
    mesh.vertexBuffer = _buildBuffer(gl, gl.ARRAY_BUFFER, mesh.vertices, 3);
    mesh.indexBuffer = _buildBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices, 1);
    return mesh;
}
function deleteMeshBuffers(gl, mesh) {
    gl.deleteBuffer(mesh.normalBuffer);
    gl.deleteBuffer(mesh.textureBuffer);
    gl.deleteBuffer(mesh.vertexBuffer);
    gl.deleteBuffer(mesh.indexBuffer);
}


//# sourceURL=webpack:///./src/utils.ts?`)},0:function(module,exports$1,__webpack_require__){eval(`module.exports = __webpack_require__(/*! /home/aaron/google_drive/projects/webgl-obj-loader/src/index.ts */"./src/index.ts");


//# sourceURL=webpack:///multi_./src/index.ts?`)}})}))})(webglObjLoader_min$1)),webglObjLoader_min$1.exports}var webglObjLoader_minExports=requireWebglObjLoader_min();if(!navigator.gpu)throw new Error("WebGPU not supported");const canvas=document.querySelector("#gfx-main"),errorBox=document.createElement("div");errorBox.style.position="fixed";errorBox.style.left="50%";errorBox.style.top="16px";errorBox.style.transform="translateX(-50%)";errorBox.style.zIndex="9999";errorBox.style.maxWidth="720px";errorBox.style.padding="10px 14px";errorBox.style.border="1px solid rgba(255,120,120,0.55)";errorBox.style.borderRadius="10px";errorBox.style.background="rgba(48,10,16,0.94)";errorBox.style.color="#ffd9df";errorBox.style.font='12px/1.4 "Segoe UI", system-ui, sans-serif';errorBox.style.whiteSpace="pre-wrap";errorBox.style.display="none";document.body.appendChild(errorBox);function showError(e){errorBox.textContent=e,errorBox.style.display="block"}window.addEventListener("error",e=>{showError(`Runtime error:
${e.message}`)});window.addEventListener("unhandledrejection",e=>{const t=e.reason instanceof Error?e.reason.message:String(e.reason);showError(`Unhandled promise rejection:
${t}`)});const adapter=await navigator.gpu.requestAdapter(),device=await adapter.requestDevice(),context=canvas.getContext("webgpu"),format=navigator.gpu.getPreferredCanvasFormat();let isDragging=!1,lastX=0,lastY=0,depthTexture=null,normalTexture=null,positionTexture=null,lightingBindGroup=null;const camera=new Camera;camera.yaw=-Math.PI/2;camera.pitch=.14;const UNIFORM_SIZE=288,shader=device.createShaderModule({code:shaderCode}),compilationInfo=await shader.getCompilationInfo(),shaderErrors=compilationInfo.messages.filter(e=>e.type==="error").map(e=>`Line ${e.lineNum}: ${e.message}`);shaderErrors.length>0&&showError(`Shader compilation failed:
${shaderErrors.join(`
`)}`);const pipeline=device.createRenderPipeline({layout:"auto",vertex:{module:shader,entryPoint:"vs_main",buffers:[{arrayStride:44,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"},{shaderLocation:2,offset:24,format:"float32x2"},{shaderLocation:3,offset:32,format:"float32x3"}]}]},fragment:{module:shader,entryPoint:"fs_main",targets:[{format},{format:"rgba16float"},{format:"rgba16float"}]},primitive:{topology:"triangle-list"},depthStencil:{format:"depth24plus",depthWriteEnabled:!0,depthCompare:"less"}}),bindGroupLayout=pipeline.getBindGroupLayout(0),lightingUniformBuffer=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),lightingSampler=device.createSampler({magFilter:"nearest",minFilter:"nearest"}),lightingPipeline=device.createRenderPipeline({layout:"auto",vertex:{module:shader,entryPoint:"vs_fullscreen"},fragment:{module:shader,entryPoint:"fs_lighting",targets:[{format}]},primitive:{topology:"triangle-list"}});function resize(){canvas.width=window.innerWidth*devicePixelRatio,canvas.height=window.innerHeight*devicePixelRatio,context.configure({device,format,alphaMode:"premultiplied"}),depthTexture?.destroy(),depthTexture=device.createTexture({size:[canvas.width,canvas.height],format:"depth24plus",usage:GPUTextureUsage.RENDER_ATTACHMENT}),normalTexture?.destroy(),normalTexture=device.createTexture({size:[canvas.width,canvas.height],format:"rgba16float",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),positionTexture?.destroy(),positionTexture=device.createTexture({size:[canvas.width,canvas.height],format:"rgba16float",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),lightingBindGroup=device.createBindGroup({layout:lightingPipeline.getBindGroupLayout(1),entries:[{binding:0,resource:{buffer:lightingUniformBuffer}},{binding:1,resource:lightingSampler},{binding:2,resource:normalTexture.createView()},{binding:3,resource:positionTexture.createView()}]})}resize();window.addEventListener("resize",()=>{resize(),fitCameraToScene()});canvas.addEventListener("mousedown",e=>{isDragging=!0,lastX=e.clientX,lastY=e.clientY});canvas.addEventListener("mouseup",()=>{isDragging=!1});canvas.addEventListener("mouseleave",()=>{isDragging=!1});canvas.addEventListener("mousemove",e=>{if(!isDragging)return;const t=e.clientX-lastX,a=e.clientY-lastY,n=getSelectedObject();n?(n.transform.ry+=t*.5,n.transform.rx+=a*.5,syncGui()):camera.orbit(t*.01,a*.01),lastX=e.clientX,lastY=e.clientY});canvas.addEventListener("wheel",e=>{e.preventDefault();const t=e.deltaY>0?1.08:.92;zoomCamera(t)},{passive:!1});window.addEventListener("keydown",e=>{(e.key==="+"||e.key==="=")&&zoomCamera(.92),(e.key==="-"||e.key==="_")&&zoomCamera(1.08)});const MESH_BOUNDS={beacon:{url:"/Beacon.obj",center:[125,125,125],radius:125},teapot:{url:"/Teapot.obj",center:[.217,1.575,0],radius:Math.hypot(3.217,1.575,2)}},DEFAULT_OBJECT_SCALE={sphere:1.35,cube:1.28},DEFAULT_OBJECT_Y={sphere:.05,cube:.05},DEFAULT_OBJECT_ROTATION={sphere:{rx:0,ry:0,rz:0},cube:{rx:0,ry:0,rz:0}},geometryCache=new Map,sceneObjects=[];let nextObjectId=1,selectedObjectId=null;const objectTextureSampler=device.createSampler({magFilter:"linear",minFilter:"linear",addressModeU:"repeat",addressModeV:"repeat"});function createDefaultTexture(){const e=new Uint8Array([236,234,222,255]),t=device.createTexture({size:[1,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});return device.queue.writeTexture({texture:t},e,{bytesPerRow:4},[1,1]),t}const defaultObjectTexture=createDefaultTexture();function sphericalUV(e,t=[0,0,0]){const a=vec3.normalize([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),n=.5+Math.atan2(a[2],a[0])/(2*Math.PI),r=.5-Math.asin(Math.max(-1,Math.min(1,a[1])))/Math.PI;return[n,r]}function generateCube(){const e=[{n:[0,0,1],v:[[-1,-1,1,0,1],[1,-1,1,1,1],[1,1,1,1,0],[-1,-1,1,0,1],[1,1,1,1,0],[-1,1,1,0,0]]},{n:[0,0,-1],v:[[1,-1,-1,0,1],[-1,-1,-1,1,1],[-1,1,-1,1,0],[1,-1,-1,0,1],[-1,1,-1,1,0],[1,1,-1,0,0]]},{n:[-1,0,0],v:[[-1,-1,-1,0,1],[-1,-1,1,1,1],[-1,1,1,1,0],[-1,-1,-1,0,1],[-1,1,1,1,0],[-1,1,-1,0,0]]},{n:[1,0,0],v:[[1,-1,1,0,1],[1,-1,-1,1,1],[1,1,-1,1,0],[1,-1,1,0,1],[1,1,-1,1,0],[1,1,1,0,0]]},{n:[0,1,0],v:[[-1,1,1,0,1],[1,1,1,1,1],[1,1,-1,1,0],[-1,1,1,0,1],[1,1,-1,1,0],[-1,1,-1,0,0]]},{n:[0,-1,0],v:[[-1,-1,-1,0,1],[1,-1,-1,1,1],[1,-1,1,1,0],[-1,-1,-1,0,1],[1,-1,1,1,0],[-1,-1,1,0,0]]}],t=[[1,0,0],[0,1,0],[0,0,1]],a=[];for(const n of e)for(let r=0;r<n.v.length;r++){const i=n.v[r],[s,c]=sphericalUV([i[0],i[1],i[2]]);a.push(i[0],i[1],i[2],...n.n,s,c,...t[r%3])}return new Float32Array(a)}function generateSphere(e,t){const a=[];for(let n=0;n<e;n++){const r=Math.PI*n/e,i=Math.PI*(n+1)/e;for(let s=0;s<t;s++){const c=2*Math.PI*s/t,o=2*Math.PI*(s+1)/t,d=[Math.sin(r)*Math.cos(c),Math.cos(r),Math.sin(r)*Math.sin(c)],l=[Math.sin(i)*Math.cos(c),Math.cos(i),Math.sin(i)*Math.sin(c)],u=[Math.sin(i)*Math.cos(o),Math.cos(i),Math.sin(i)*Math.sin(o)],h=[Math.sin(r)*Math.cos(o),Math.cos(r),Math.sin(r)*Math.sin(o)],[f,_]=sphericalUV(d),[b,v]=sphericalUV(l),[g,x]=sphericalUV(u),[T,E]=sphericalUV(h);let y=vec3.sub(l,d),w=vec3.sub(u,d),p=vec3.normalize(vec3.cross(y,w));a.push(...d,...p,f,_,1,0,0),a.push(...l,...p,b,v,0,1,0),a.push(...u,...p,g,x,0,0,1),y=vec3.sub(u,d),w=vec3.sub(h,d),p=vec3.normalize(vec3.cross(y,w)),a.push(...d,...p,f,_,1,0,0),a.push(...u,...p,g,x,0,1,0),a.push(...h,...p,T,E,0,0,1)}}return new Float32Array(a)}function computeBoundingSphere(e,t=11){let a=1/0,n=1/0,r=1/0,i=-1/0,s=-1/0,c=-1/0;for(let l=0;l<e.length;l+=t){const u=e[l],h=e[l+1],f=e[l+2];a=Math.min(a,u),n=Math.min(n,h),r=Math.min(r,f),i=Math.max(i,u),s=Math.max(s,h),c=Math.max(c,f)}const o=[(a+i)*.5,(n+s)*.5,(r+c)*.5];let d=0;for(let l=0;l<e.length;l+=t)d=Math.max(d,Math.hypot(e[l]-o[0],e[l+1]-o[1],e[l+2]-o[2]));return{center:o,radius:d}}function buildIndexedVertexData(e,t,a){const n=e.length/3,r=new Float32Array(n*11);for(let i=0;i<n;i++){const s=i*3,c=i*2,o=i*11;r[o]=e[s],r[o+1]=e[s+1],r[o+2]=e[s+2],r[o+3]=t[s]??0,r[o+4]=t[s+1]??0,r[o+5]=t[s+2]??0,r[o+6]=a[c]??0,r[o+7]=a[c+1]??0,r[o+8]=0,r[o+9]=0,r[o+10]=0}return r}function computeSphericalUVs(e,t){const a=e.length/3,n=new Float32Array(a*2);for(let r=0;r<a;r++){const[i,s]=sphericalUV([e[r*3],e[r*3+1],e[r*3+2]],t);n[r*2]=i,n[r*2+1]=s}return n}function computeVertexNormalsFromFaces(e,t){const a=new Float32Array(e.length);for(let n=0;n<t.length;n+=3){const r=t[n]*3,i=t[n+1]*3,s=t[n+2]*3,c=[e[r],e[r+1],e[r+2]],o=[e[i],e[i+1],e[i+2]],d=[e[s],e[s+1],e[s+2]],l=vec3.normalize(vec3.cross(vec3.sub(o,c),vec3.sub(d,c)));a[r]+=l[0],a[r+1]+=l[1],a[r+2]+=l[2],a[i]+=l[0],a[i+1]+=l[1],a[i+2]+=l[2],a[s]+=l[0],a[s+1]+=l[1],a[s+2]+=l[2]}for(let n=0;n<a.length;n+=3){const r=vec3.normalize([a[n],a[n+1],a[n+2]]);a[n]=r[0],a[n+1]=r[1],a[n+2]=r[2]}return a}function createOBJGeometryFromMesh(e,t){const a=e.toLowerCase(),n=a.includes("beacon")?MESH_BOUNDS.beacon:a.includes("teapot")?MESH_BOUNDS.teapot:null,r=computeBoundingSphere(new Float32Array(t.vertices),3),i=n?.center??r.center,s=n?.radius??r.radius,c=computeVertexNormalsFromFaces(t.vertices,t.indices),o=computeSphericalUVs(t.vertices,i);return{vertexData:buildIndexedVertexData(t.vertices,c,o),indexData:new Uint32Array(t.indices),center:i,radius:s}}async function loadOBJGeometry(e){const t=MESH_BOUNDS[e],n=await(await fetch(t.url)).text(),r=new webglObjLoader_minExports.Mesh(n);return createOBJGeometryFromMesh(e,r)}function buildPrimitiveGeometry(e){const t=e==="cube"?generateCube():generateSphere(64,64),{center:a,radius:n}=computeBoundingSphere(t);return{vertexData:t,center:a,radius:n}}function uploadGeometry(e){const t=device.createBuffer({size:e.vertexData.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});device.queue.writeBuffer(t,0,e.vertexData.buffer,e.vertexData.byteOffset,e.vertexData.byteLength);let a,n;return e.indexData&&(a=device.createBuffer({size:e.indexData.byteLength,usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST}),device.queue.writeBuffer(a,0,e.indexData.buffer,e.indexData.byteOffset,e.indexData.byteLength),n=e.indexData.length),{vertexBuffer:t,vertexCount:e.vertexData.length/11,indexBuffer:a,indexCount:n,center:e.center,radius:e.radius}}async function getGeometry(e){let t=geometryCache.get(e);return t||(t=(async()=>uploadGeometry(e==="cube"||e==="sphere"?buildPrimitiveGeometry(e):await loadOBJGeometry(e)))(),geometryCache.set(e,t)),t}function createObjectResources(){const e=device.createBuffer({size:UNIFORM_SIZE,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),t=device.createBindGroup({layout:bindGroupLayout,entries:[{binding:0,resource:{buffer:e}},{binding:1,resource:objectTextureSampler},{binding:2,resource:defaultObjectTexture.createView()}]});return{uniformBuffer:e,bindGroup:t}}function rebuildObjectBindGroup(e){e.bindGroup=device.createBindGroup({layout:bindGroupLayout,entries:[{binding:0,resource:{buffer:e.uniformBuffer}},{binding:1,resource:objectTextureSampler},{binding:2,resource:e.texture.createView()}]})}function makeLabel(e){return`${nextObjectId}. ${e.charAt(0).toUpperCase()}${e.slice(1)}`}function makeCustomLabel(e){return`${nextObjectId}. ${e.replace(/\.obj$/i,"")}`}function nextSpawnPosition(){if(sceneObjects.length===0)return[0,0,0];let e=-1/0;for(const t of sceneObjects){const a=Math.max(Math.abs(t.transform.sx),Math.abs(t.transform.sy),Math.abs(t.transform.sz)),n=t.transform.tx+t.geometry.radius*a;e=Math.max(e,n)}return[e+1.75,0,0]}function defaultTransform(e,t){const a=t==="sphere"||t==="cube"?DEFAULT_OBJECT_SCALE[t]:1,n=t==="sphere"||t==="cube"?DEFAULT_OBJECT_Y[t]:e[1],r=t==="sphere"||t==="cube"?DEFAULT_OBJECT_ROTATION[t]:{rx:0,ry:0,rz:0};return{tx:e[0],ty:n,tz:e[2],rx:r.rx,ry:r.ry,rz:r.rz,sx:a,sy:a,sz:a}}async function addObject(e,t,a=!0){const n=await getGeometry(e),r=nextSpawnPosition(),i={id:nextObjectId,shape:e,label:makeLabel(e),geometry:n,transform:{...defaultTransform(r,e),...t},...createObjectResources(),texture:defaultObjectTexture,textureFileName:"Default",useTexture:!1,ownsTexture:!1};rebuildObjectBindGroup(i),nextObjectId+=1,sceneObjects.push(i),a?selectObject(i.id):(fitCameraToScene(),syncGui())}async function addObjFile(e){const t=await e.text(),a=uploadGeometry(createOBJGeometryFromMesh(e.name,new webglObjLoader_minExports.Mesh(t))),n=nextSpawnPosition(),r={id:nextObjectId,shape:"obj",label:makeCustomLabel(e.name),geometry:a,transform:{...defaultTransform(n,"obj")},...createObjectResources(),texture:defaultObjectTexture,textureFileName:"Default",useTexture:!1,ownsTexture:!1};rebuildObjectBindGroup(r),nextObjectId+=1,sceneObjects.push(r),selectObject(r.id)}function removeSelectedObject(){if(selectedObjectId===null)return;const e=sceneObjects.findIndex(a=>a.id===selectedObjectId);if(e<0)return;const[t]=sceneObjects.splice(e,1);t.uniformBuffer.destroy(),t.ownsTexture&&t.texture.destroy(),selectedObjectId=null,fitCameraToScene(),syncGui()}function getSelectedObject(){return sceneObjects.find(e=>e.id===selectedObjectId)??null}function buildModelMatrix(e){let t=mat4.translation(e.transform.tx,e.transform.ty,e.transform.tz);return t=mat4.rotateX(t,e.transform.rx*Math.PI/180),t=mat4.rotateY(t,e.transform.ry*Math.PI/180),t=mat4.rotateZ(t,e.transform.rz*Math.PI/180),t=mat4.multiply(t,mat4.scaling(e.transform.sx,e.transform.sy,e.transform.sz)),t=mat4.multiply(t,mat4.translation(-e.geometry.center[0],-e.geometry.center[1],-e.geometry.center[2])),t}function getSceneBounds(){if(sceneObjects.length===0)return{center:[0,0,0],radius:2};let e=1/0,t=1/0,a=1/0,n=-1/0,r=-1/0,i=-1/0;for(const o of sceneObjects){const d=Math.max(Math.abs(o.transform.sx),Math.abs(o.transform.sy),Math.abs(o.transform.sz)),l=o.geometry.radius*d,u=o.transform.tx,h=o.transform.ty,f=o.transform.tz;e=Math.min(e,u-l),t=Math.min(t,h-l),a=Math.min(a,f-l),n=Math.max(n,u+l),r=Math.max(r,h+l),i=Math.max(i,f+l)}const s=[(e+n)*.5,(t+r)*.5,(a+i)*.5],c=Math.hypot(n-s[0],r-s[1],i-s[2]);return{center:s,radius:Math.max(c,1)}}function fitCameraToScene(){const{center:e,radius:t}=getSceneBounds(),a=60*Math.PI/180,n=canvas.width/Math.max(canvas.height,1),r=2*Math.atan(Math.tan(a/2)*n),i=Math.min(a,r),s=t/Math.sin(i/2);camera.setOrbitTarget(e),camera.setOrbitDistance(s*1.15)}function fitCameraToObject(e){const t=[e.transform.tx,e.transform.ty,e.transform.tz];camera.setOrbitTarget(t)}function getZoomLimits(){const{radius:e}=getSceneBounds();return{min:Math.max(e*1.15,.5),max:Math.max(e*8,20)}}function zoomCamera(e){const t=getZoomLimits(),a=Math.min(t.max,Math.max(t.min,camera.distance*e));camera.setOrbitDistance(a)}function setStartupView(){camera.yaw=-Math.PI/2,camera.pitch=-.28,camera.setOrbitTarget([0,.28,0]),camera.setOrbitDistance(8.6)}function syncGui(){updateSceneList(sceneObjects.map(t=>({id:t.id,label:t.label,active:t.id===selectedObjectId})),t=>{selectObject(t)});const e=getSelectedObject();updateSelectionState(e?{title:`SELECTED -- ${e.label.toUpperCase()}`,values:{...e.transform}}:null),updateTextureState(e?{fileName:e.textureFileName,useTexture:e.useTexture}:null)}function selectObject(e){selectedObjectId=e;const t=getSelectedObject();t?fitCameraToObject(t):fitCameraToScene(),syncGui()}initGUI({onAddShape:e=>{addObject(e)},onAddObjFile:e=>{addObjFile(e).catch(t=>{showError(`OBJ load failed:
${t instanceof Error?t.message:String(t)}`)})},onSelectSceneItem:e=>{selectObject(e)},onDeselect:()=>{selectObject(null)},onRemoveSelected:()=>{removeSelectedObject()},onTransformChange:(e,t)=>{const a=getSelectedObject();a&&(a.transform[e]=t,(e==="tx"||e==="ty"||e==="tz"||e==="sx"||e==="sy"||e==="sz")&&fitCameraToScene())},onTextureUpload:e=>{const t=getSelectedObject();t&&(async()=>{const a=await createImageBitmap(e,{colorSpaceConversion:"none"}),n=device.createTexture({size:[a.width,a.height],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});device.queue.copyExternalImageToTexture({source:a},{texture:n},[a.width,a.height]),t.ownsTexture&&t.texture.destroy(),t.texture=n,t.textureFileName=e.name,t.useTexture=!0,t.ownsTexture=!0,rebuildObjectBindGroup(t),syncGui()})().catch(a=>showError(`Texture upload failed:
${a instanceof Error?a.message:String(a)}`))},onToggleUseTexture:e=>{const t=getSelectedObject();t&&(t.useTexture=e,syncGui())}});await addObject("sphere",{tx:-2.5,ty:.05,tz:0,sx:1.35,sy:1.35,sz:1.35},!1);await addObject("cube",{tx:2.5,ty:.05,tz:0,rx:0,ry:0,rz:0,sx:1.28,sy:1.28,sz:1.28},!1);selectedObjectId=null;syncGui();setStartupView();const startTime=performance.now();function writeObjectUniforms(e,t,a,n){const r=buildModelMatrix(e),i=mat4.normalMatrix(r),s=mat4.multiply(mat4.multiply(t,a),r),c=new ArrayBuffer(UNIFORM_SIZE),o=new Float32Array(c),d=new Uint32Array(c),l=camera.position[0],u=camera.position[1]+2,h=camera.position[2],[f,_,b]=hexToRgb(gui.objectColor),[v,g,x]=hexToRgb(gui.lightColor);o.set(s,0),o.set(r,16),o.set(i,32),o[48]=l,o[49]=u,o[50]=h,o[52]=v,o[53]=g,o[54]=x,o[56]=gui.ambient,o[57]=gui.diffuse,o[58]=gui.specular,o[59]=gui.shininess,o[60]=camera.position[0],o[61]=camera.position[1],o[62]=camera.position[2],d[63]=gui.modelId,o[64]=f,o[65]=_,o[66]=b,o[67]=n,o[68]=gui.wireframe?1:0,d[69]=e.useTexture?1:0,device.queue.writeBuffer(e.uniformBuffer,0,c)}function writeLightingUniforms(){const e=new ArrayBuffer(80),t=new Float32Array(e),a=new Uint32Array(e),[n,r,i]=hexToRgb(gui.objectColor),[s,c,o]=hexToRgb(gui.lightColor);t[0]=camera.position[0],t[1]=camera.position[1],t[2]=camera.position[2],a[3]=gui.modelId,t[4]=camera.position[0],t[5]=camera.position[1]+2,t[6]=camera.position[2],t[8]=s,t[9]=c,t[10]=o,t[12]=gui.ambient,t[13]=gui.diffuse,t[14]=gui.specular,t[15]=gui.shininess,t[16]=n,t[17]=r,t[18]=i,device.queue.writeBuffer(lightingUniformBuffer,0,e)}function frame(e){const t=(e-startTime)/1e3;gui.autoRotLight&&updateLightDisplay(Math.cos(t)*4,Math.sin(t)*4);const a=getSceneBounds(),n=canvas.width/Math.max(canvas.height,1),r=60*Math.PI/180,i=Math.max(.01,camera.distance-a.radius*1.8),s=camera.distance+a.radius*1.8,c=mat4.perspective(r,n,i,s),o=camera.getViewMatrix(),d=device.createCommandEncoder(),l=d.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),clearValue:{r:.08,g:.08,b:.12,a:1},loadOp:"clear",storeOp:"store"},{view:normalTexture.createView(),clearValue:{r:0,g:0,b:0,a:0},loadOp:"clear",storeOp:"store"},{view:positionTexture.createView(),clearValue:{r:0,g:0,b:0,a:0},loadOp:"clear",storeOp:"store"}],depthStencilAttachment:{view:depthTexture.createView(),depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store"}});l.setPipeline(pipeline);for(const u of sceneObjects)writeObjectUniforms(u,c,o,t),l.setBindGroup(0,u.bindGroup),l.setVertexBuffer(0,u.geometry.vertexBuffer),u.geometry.indexBuffer&&u.geometry.indexCount?(l.setIndexBuffer(u.geometry.indexBuffer,"uint32"),l.drawIndexed(u.geometry.indexCount)):l.draw(u.geometry.vertexCount);if(l.end(),gui.modelId===2){writeLightingUniforms();const u=d.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),clearValue:{r:.08,g:.08,b:.12,a:1},loadOp:"clear",storeOp:"store"}]});u.setPipeline(lightingPipeline),u.setBindGroup(1,lightingBindGroup),u.draw(3),u.end()}device.queue.submit([d.finish()]),requestAnimationFrame(frame)}requestAnimationFrame(frame);
