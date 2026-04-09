export const gui = {
  modelId: 2,
  wireframe: false,
  ambient: 0.14,
  diffuse: 0.78,
  specular: 0.12,
  shininess: 32,
  lightX: 3.8,
  lightY: 3.4,
  lightZ: 4.6,
  autoRotLight: false,
  objectColor: "#6f96e3",
  lightColor: "#ffffff",
};

export type PrimitiveShape = "cube" | "sphere";
export type SceneShape = PrimitiveShape | "beacon" | "teapot";
export type TransformKey = "tx" | "ty" | "tz" | "rx" | "ry" | "rz" | "sx" | "sy" | "sz";
export type SceneListItem = { id: number; label: string; active: boolean };
export type SelectionState = { title: string; values: Record<TransformKey, number> } | null;
export type TextureState = { fileName: string; useTexture: boolean } | null;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

const MODEL_DESCS: Record<number, string> = {
  1: "Gouraud: lighting computed per vertex and interpolated across the face.",
  2: "Phong: normals interpolated per fragment, lighting per pixel.",
  3: "Wireframe: black edges on white fill, hidden surfaces removed by z-buffer.",
  4: "Normals: world-space normals encoded as RGB.",
  5: "Texture: procedural checker texture mapped with UVs.",
  6: "Depth: grayscale from near to far using fragment depth.",
  7: "UV Coords: U in red and V in green.",
};

export function updateLightDisplay(lx: number, lz: number) {
  const lightX = document.getElementById("lightX") as HTMLInputElement | null;
  const lightXVal = document.getElementById("lightX-val");
  const lightZ = document.getElementById("lightZ") as HTMLInputElement | null;
  const lightZVal = document.getElementById("lightZ-val");

  if (lightX) lightX.value = lx.toFixed(1);
  if (lightXVal) lightXVal.textContent = lx.toFixed(1);
  if (lightZ) lightZ.value = lz.toFixed(1);
  if (lightZVal) lightZVal.textContent = lz.toFixed(1);
}

function slider(id: string, label: string, min: number, max: number, step: number, val: number) {
  return `
  <div class="slider-row">
    <span class="slider-label">${label}</span>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}">
    <span class="slider-val" id="${id}-val">${val}</span>
  </div>`;
}

export function initGUI(handlers: {
  onAddShape: (shape: PrimitiveShape) => void;
  onAddObjFile: (file: File) => void;
  onSelectSceneItem: (id: number) => void;
  onDeselect: () => void;
  onRemoveSelected: () => void;
  onTransformChange: (key: TransformKey, value: number) => void;
  onTextureUpload: (file: File) => void;
  onToggleUseTexture: (value: boolean) => void;
}) {
  const overlay = document.createElement("div");
  overlay.id = "gui";
  overlay.innerHTML = `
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
      ${slider("tx", "Translate X", -8, 8, 0.1, 0)}
      ${slider("ty", "Translate Y", -8, 8, 0.1, 0)}
      ${slider("tz", "Translate Z", -8, 8, 0.1, 0)}
      ${slider("rx", "Rotate X", -180, 180, 1, 0)}
      ${slider("ry", "Rotate Y", -180, 180, 1, 0)}
      ${slider("rz", "Rotate Z", -180, 180, 1, 0)}
      ${slider("sx", "Scale X", 0.2, 2, 0.01, 1)}
      ${slider("sy", "Scale Y", 0.2, 2, 0.01, 1)}
      ${slider("sz", "Scale Z", 0.2, 2, 0.01, 1)}
    </div>

    <div class="gui-section">
      <div class="gui-label">MATERIAL</div>
      ${slider("ambient", "Ambient (Ka)", 0, 1, 0.01, gui.ambient)}
      ${slider("diffuse", "Diffuse (Kd)", 0, 1, 0.01, gui.diffuse)}
      ${slider("specular", "Specular (Ks)", 0, 1, 0.01, gui.specular)}
      ${slider("shininess", "Shininess (n)", 1, 256, 1, gui.shininess)}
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
</div>`;
  document.body.appendChild(overlay);

  document.getElementById("add-sphere")!.addEventListener("click", () => handlers.onAddShape("sphere"));
  document.getElementById("add-cube")!.addEventListener("click", () => handlers.onAddShape("cube"));
  (document.getElementById("obj-upload") as HTMLInputElement).addEventListener("change", e => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    document.getElementById("obj-file-name")!.textContent = file.name;
    handlers.onAddObjFile(file);
  });
  document.getElementById("deselect-btn")!.addEventListener("click", handlers.onDeselect);
  document.getElementById("remove-btn")!.addEventListener("click", handlers.onRemoveSelected);

  document.querySelectorAll<HTMLButtonElement>(".render-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      gui.modelId = Number(btn.dataset.id);
      document.querySelectorAll(".render-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("model-desc")!.textContent = MODEL_DESCS[gui.modelId];
    });
  });

  (["ambient", "diffuse", "specular", "shininess"] as const).forEach(id => {
    const el = document.getElementById(id) as HTMLInputElement;
    const valEl = document.getElementById(`${id}-val`)!;
    el.addEventListener("input", () => {
      gui[id] = parseFloat(el.value);
      valEl.textContent = el.value;
    });
  });

  (["tx", "ty", "tz", "rx", "ry", "rz", "sx", "sy", "sz"] as const).forEach(id => {
    const el = document.getElementById(id) as HTMLInputElement;
    const valEl = document.getElementById(`${id}-val`)!;
    el.addEventListener("input", () => {
      valEl.textContent = el.value;
      handlers.onTransformChange(id, parseFloat(el.value));
    });
  });

  (document.getElementById("objectColor") as HTMLInputElement)
    .addEventListener("input", e => { gui.objectColor = (e.target as HTMLInputElement).value; });

  (document.getElementById("lightColor") as HTMLInputElement)
    .addEventListener("input", e => { gui.lightColor = (e.target as HTMLInputElement).value; });

  (document.getElementById("texture-upload") as HTMLInputElement)
    .addEventListener("change", e => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      document.getElementById("texture-file-name")!.textContent = file.name;
      handlers.onTextureUpload(file);
    });

  (document.getElementById("use-texture") as HTMLInputElement)
    .addEventListener("change", e => {
      handlers.onToggleUseTexture((e.target as HTMLInputElement).checked);
    });

  document.getElementById("model-desc")!.textContent = MODEL_DESCS[gui.modelId];
}

export function updateSceneList(items: SceneListItem[], onSelectSceneItem: (id: number) => void) {
  const list = document.getElementById("scene-list");
  if (!list) return;

  list.innerHTML = items
    .map(item => `<button class="scene-item${item.active ? " active" : ""}" data-id="${item.id}">${item.label}</button>`)
    .join("");

  list.querySelectorAll<HTMLButtonElement>(".scene-item").forEach(btn => {
    btn.addEventListener("click", () => onSelectSceneItem(Number(btn.dataset.id)));
  });
}

export function updateSelectionState(state: SelectionState) {
  const title = document.getElementById("selection-title");
  if (title) title.textContent = state ? state.title : "NO SELECTION -- CAMERA ORBIT MODE";

  const defaults: Record<TransformKey, number> = state?.values ?? {
    tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
  };

  (Object.keys(defaults) as TransformKey[]).forEach(key => {
    const input = document.getElementById(key) as HTMLInputElement | null;
    const value = document.getElementById(`${key}-val`);
    if (!input || !value) return;
    input.value = String(defaults[key]);
    value.textContent = String(defaults[key]);
  });
}

export function updateTextureState(state: TextureState) {
  const fileName = document.getElementById("texture-file-name");
  const checkbox = document.getElementById("use-texture") as HTMLInputElement | null;
  if (fileName) fileName.textContent = state?.fileName || "Ningún archivo seleccionado";
  if (checkbox) checkbox.checked = state?.useTexture ?? false;
}

