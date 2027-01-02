const CAMERA_DEFAULTS = {
  position: new THREE.Vector3(4.5, 8.5, 26.5),
  target: new THREE.Vector3(4.5, 1.2, 2.5),
  fov: 45,
};

const container = document.querySelector("#scene");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080c16);
scene.fog = new THREE.FogExp2(0x080c16, 0.022);

const camera = new THREE.PerspectiveCamera(
  CAMERA_DEFAULTS.fov,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.copy(CAMERA_DEFAULTS.position);
camera.lookAt(CAMERA_DEFAULTS.target);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const clock = new THREE.Clock();
let rainPositions;
const orbitTarget = CAMERA_DEFAULTS.target.clone();
let orbitingCharacter = false;
const cameraOffset = camera.position.clone().sub(orbitTarget);
let cameraDistance = cameraOffset.length();
let cameraYaw = Math.atan2(cameraOffset.x, cameraOffset.z);
let cameraPitch = Math.asin(cameraOffset.y / cameraDistance);
let cameraRoll = 0;
const pressedKeys = new Set();
const CAMERA_MOVE_SPEED = 6;
const CAMERA_ROTATION_SPEED = 0.35;
const CAMERA_FAST_MULTIPLIER = 4;
const CAMERA_MOUSE_SENSITIVITY = 0.0035;
const CAMERA_ZOOM_STEP = 1.2;
const CAMERA_ZOOM_SPEED = 6;
const CAMERA_MIN_DISTANCE = 3.5;
const CAMERA_MAX_DISTANCE = 30;
const CAMERA_FOV_SPEED = 30;

function addMesh(geometry, material, parent, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(position[0], position[1], position[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Change each character's position below with [X, Y, Z] coordinates.
const characters = [
  {
    name: "Spider-Man",
    format: "glb",
    position: [13, 0, -1.35],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "spiderman.glb",
  },
  {
    name: "Doctor Octopus",
    format: "glb",
    position: [10, 0, -1.35],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "doc_ock.glb",
  },
  {
    name: "Electro",
    format: "glb",
    position: [-5.9, 0, 6.3],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "electro.glb",
  },
  {
    name: "Norman Osborn",
    format: "glb",
    position: [15, 0, -1.35],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "green_goblin.glb",
  },
  {
    name: "Sand Man",
    format: "glb",
    position: [-3.2, 0, 14],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "sand_man.glb",
  },
  {
    name: "Aunt May",
    format: "glb",
    position: [-5.9, 0, 14],
    modelPath: "./characters_same_size/",
    texturePath: "./characters_same_size/",
    file: "AuntMay.glb",
  }
];

function createCharacterManager(texturePath, textureAliases = {}) {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    const cleanUrl = url.split("?")[0];
    const filename = decodeURIComponent(cleanUrl.split(/[\\/]/).pop());
    if (/\.(png|jpe?g|tga|dds)$/i.test(filename)) {
      const textureName = textureAliases[filename.toLowerCase()] || filename;
      return `${texturePath}${encodeURIComponent(textureName)}`;
    }
    return url;
  });
  return manager;
}

function placeCharacter(model, character) {
  model.name = character.name;
  model.rotation.y = 0.45;
  model.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.y <= 0 || size.x <= 0) {
    throw new Error(`${character.name} has empty or invalid model bounds`);
  }

  model.scale.multiplyScalar(Math.min(3 / size.y, 2.2 / size.x));
  model.updateMatrixWorld(true);
  const scaledBounds = new THREE.Box3().setFromObject(model);
  if (character.position) {
    model.position.x += character.position[0] - (scaledBounds.min.x + scaledBounds.max.x) / 2;
    model.position.y += character.position[1] - scaledBounds.min.y;
    model.position.z += character.position[2] - (scaledBounds.min.z + scaledBounds.max.z) / 2;
  } else {
    model.position.x += character.x - (scaledBounds.min.x + scaledBounds.max.x) / 2;
    model.position.y -= scaledBounds.min.y;
    model.position.z = 2.8 - (scaledBounds.min.z + scaledBounds.max.z) / 2;
  }
  model.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  character.model = model;
  scene.add(model);
}

characters.forEach((character) => {
  const manager = createCharacterManager(character.texturePath, character.textureAliases);
  const onLoaded = (model) => {
    try {
      placeCharacter(model, character);
    } catch (error) {
      console.error(`Could not place ${character.name}`, error);
    }
  };
  const onError = (error) => {
    console.error(`Could not load ${character.name}`, error);
  };

  try {
    if (character.format === "glb") {
      new THREE.GLTFLoader(manager).load(
        `${character.modelPath}${character.file}`,
        (gltf) => onLoaded(gltf.scene),
        undefined,
        onError
      );
    } else if (character.format === "fbx") {
      new THREE.FBXLoader(manager)
        .setPath(character.modelPath)
        .load(character.file, onLoaded, undefined, onError);
    } else {
      const materialLoader = new THREE.MTLLoader(manager).setPath(character.modelPath);
      materialLoader.load("untitled.mtl", (materials) => {
        materials.preload();
        new THREE.OBJLoader(manager)
          .setPath(character.modelPath)
          .setMaterials(materials)
          .load(character.file, onLoaded, undefined, onError);
      }, undefined, onError);
    }
  } catch (error) {
    onError(error);
  }
});

const HOUSE_HEIGHT = 16;
// Change these coordinates to move the house: X = left/right, Y = up/down, Z = forward/back.
const HOUSE_POSITION = [0, 0, 0];
const CAMERA_WALL_CLEARANCE = 0.2;
const houseWalls = [];

function loadHouse() {
  new THREE.GLTFLoader().load(
    "./House/house2.glb",
    (gltf) => {
      try {
        const house = gltf.scene;
        house.name = "House2";
        house.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(house);
        const size = bounds.getSize(new THREE.Vector3());
        if (bounds.isEmpty() || size.y <= 0) {
          throw new Error("House2 has empty model bounds");
        }
        house.scale.multiplyScalar(HOUSE_HEIGHT / size.y);
        house.updateMatrixWorld(true);
        const scaledBounds = new THREE.Box3().setFromObject(house);
        house.position.x += HOUSE_POSITION[0] - (scaledBounds.min.x + scaledBounds.max.x) / 2;
        house.position.y += HOUSE_POSITION[1] - scaledBounds.min.y;
        house.position.z += HOUSE_POSITION[2] - (scaledBounds.min.z + scaledBounds.max.z) / 2;
        house.updateMatrixWorld(true);
        house.traverse((child) => {
          if (!child.isMesh) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          if (materials.some((material) => material && material.name.toLowerCase() === "walls")) {
            const bounds = new THREE.Box3().setFromObject(child).expandByScalar(CAMERA_WALL_CLEARANCE);
            houseWalls.push({ mesh: child, visible: child.visible, bounds });
          }
        });
        scene.add(house);
      } catch (error) {
        console.error("Could not place House2", error);
      }
    },
    undefined,
    (error) => {
      console.error("Could not load House2 GLB", error);
    }
  );
}

function updateHouseWallVisibility() {
  houseWalls.forEach(({ mesh, visible, bounds }) => {
    mesh.visible = visible && !bounds.containsPoint(camera.position);
  });
}

function createCity() {
  const buildingMaterial = new THREE.MeshStandardMaterial({
    color: 0x101d30,
    roughness: 0.88,
    metalness: 0.12,
  });
  const windowMaterials = [
    new THREE.MeshBasicMaterial({ color: 0x244766 }),
    new THREE.MeshBasicMaterial({ color: 0x94613c }),
    new THREE.MeshBasicMaterial({ color: 0x162d46 }),
  ];

  function makeBuilding(position, size, inwardFacing, seed) {
    const building = addMesh(
      new THREE.BoxGeometry(size[0], size[1], size[2]),
      buildingMaterial,
      scene,
      position
    );
    building.castShadow = false;

    const columns = Math.max(3, Math.floor(size[2] / 0.55));
    const rows = Math.max(4, Math.floor(size[1] / 0.85));
    const faceX = position[0] + inwardFacing * (size[0] / 2 + 0.012);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const lit = (row * 7 + column * 11 + seed) % 9;
        if (lit > 5) continue;
        const window = new THREE.Mesh(
          new THREE.PlaneGeometry(0.23, 0.34),
          windowMaterials[(row + column + seed) % windowMaterials.length]
        );
        window.position.set(
          faceX,
          position[1] - size[1] / 2 + 0.58 + row * 0.78,
          position[2] - size[2] / 2 + 0.35 + column * (size[2] - 0.7) / Math.max(columns - 1, 1)
        );
        window.rotation.y = inwardFacing > 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(window);
      }
    }
  }

  makeBuilding([-5.35, 5.2, -0.1], [3.2, 10.4, 5.2], 1, 1);
  makeBuilding([-6.2, 4.7, -6.4], [3.8, 9.4, 5.5], 1, 2);
  makeBuilding([5.6, 5.7, -1.2], [3.5, 11.4, 5.2], -1, 3);
  makeBuilding([6.7, 4.5, -7.5], [4.1, 9, 5.8], -1, 4);
  makeBuilding([-1.6, 5.9, -14], [6.2, 11.8, 3], 1, 5);
  makeBuilding([5, 6.1, -15], [6, 12.2, 3], -1, 6);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.55),
    new THREE.MeshBasicMaterial({
      color: 0xf05b78,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    })
  );
  sign.position.set(-4.2, 7.1, -4.7);
  sign.rotation.y = -0.38;
  scene.add(sign);
}

loadHouse();

function createStreet() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({
      color: 0x0b111c,
      roughness: 0.3,
      metalness: 0.56,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  scene.add(ground);

  const platform = new THREE.Group();
  const base = addMesh(
    new THREE.CylinderGeometry(1.25, 1.38, 0.1, 64),
    new THREE.MeshStandardMaterial({ color: 0x101b2b, metalness: 0.62, roughness: 0.36 }),
    platform,
    [0.55, 0.02, 0]
  );
  base.castShadow = false;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.27, 0.018, 8, 72),
    new THREE.MeshBasicMaterial({ color: 0x51b9d1 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0.55, 0.077, 0);
  platform.add(rim);
  scene.add(platform);

  const laneMaterial = new THREE.MeshBasicMaterial({
    color: 0x45617c,
    transparent: true,
    opacity: 0.16,
  });
  for (let i = -4; i <= 4; i += 1) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 40), laneMaterial);
    line.rotation.x = -Math.PI / 2;
    line.position.set(i * 1.15, -0.064, -4);
    scene.add(line);
  }

  const puddleMaterial = new THREE.MeshBasicMaterial({
    color: 0x22516b,
    transparent: true,
    opacity: 0.24,
  });
  [
    [-2.4, -0.055, 0.4, 0.54],
    [2.3, -0.054, -1.2, 0.72],
    [1.65, -0.053, 2.1, 0.42],
    [-3.1, -0.056, -2.2, 0.62],
  ].forEach(([x, y, z, radius]) => {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 36),
      puddleMaterial
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x, y, z);
    puddle.scale.set(1.7, 0.58, 1);
    scene.add(puddle);
  });
}


function createAtmosphere() {
  scene.add(new THREE.HemisphereLight(0x8db7e2, 0x0a0c12, 0.5));

  const moonlight = new THREE.DirectionalLight(0x90caff, 1.35);
  moonlight.position.set(-4, 8, 5);
  moonlight.castShadow = true;
  moonlight.shadow.mapSize.set(1024, 1024);
  moonlight.shadow.camera.left = -7;
  moonlight.shadow.camera.right = 7;
  moonlight.shadow.camera.top = 8;
  moonlight.shadow.camera.bottom = -2;
  moonlight.shadow.bias = -0.0004;
  scene.add(moonlight);

  const warmRim = new THREE.SpotLight(0xf05b78, 9, 18, Math.PI / 5, 0.65, 1.4);
  warmRim.position.set(3.2, 5.6, -2.8);
  warmRim.target.position.set(-0.25, 1.8, 0);
  scene.add(warmRim, warmRim.target);

  const frontFill = new THREE.PointLight(0x5494dc, 1.8, 12, 1.8);
  frontFill.position.set(2, 3, 5);
  scene.add(frontFill);

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const context = glowCanvas.getContext("2d");
  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, "rgba(70, 139, 190, 0.38)");
  gradient.addColorStop(0.3, "rgba(44, 91, 137, 0.19)");
  gradient.addColorStop(1, "rgba(18, 33, 54, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.position.set(0, 4.2, -11);
  glow.scale.set(19, 13, 1);
  scene.add(glow);

  const rainCount = 520;
  rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i += 1) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 24;
    rainPositions[i * 3 + 1] = Math.random() * 12;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 28 - 3;
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.Points(
    rainGeometry,
    new THREE.PointsMaterial({
      color: 0x9bc7df,
      size: 0.025,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
  );
  rain.name = "Rain";
  scene.add(rain);
}

createAtmosphere();

function updateCameraOrientation() {
  const horizontalDistance = cameraDistance * Math.cos(cameraPitch);
  camera.position.set(
    orbitTarget.x + Math.sin(cameraYaw) * horizontalDistance,
    orbitTarget.y + Math.sin(cameraPitch) * cameraDistance,
    orbitTarget.z + Math.cos(cameraYaw) * horizontalDistance
  );
  camera.up.set(0, 1, 0);
  const forward = orbitTarget.clone().sub(camera.position).normalize();
  camera.up.applyAxisAngle(forward, cameraRoll);
  camera.lookAt(orbitTarget);
}

function getMovementMultiplier() {
  return pressedKeys.has("shift") ? CAMERA_FAST_MULTIPLIER : 1;
}

function zoomCamera(amount, multiplier = getMovementMultiplier()) {
  cameraDistance = THREE.MathUtils.clamp(
    cameraDistance + amount * multiplier,
    CAMERA_MIN_DISTANCE,
    CAMERA_MAX_DISTANCE
  );
  updateCameraOrientation();
}

function focusCharacter() {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const models = characters.filter((character) => character.model).map((character) => character.model);
  const intersection = raycaster.intersectObjects(models, true)[0];
  let targetCharacter;
  if (intersection) {
    let modelRoot = intersection.object;
    while (modelRoot.parent && modelRoot.parent !== scene) {
      modelRoot = modelRoot.parent;
    }
    targetCharacter = characters.find((character) => character.model === modelRoot);
  } else {
    const candidates = characters
      .filter((character) => character.model)
      .map((character) => {
        const bounds = new THREE.Box3().setFromObject(character.model);
        const center = bounds.getCenter(new THREE.Vector3()).project(camera);
        return { character, center, distance: Math.hypot(center.x, center.y) };
      })
      .filter(({ center, distance }) => center.z >= -1 && center.z <= 1 && distance <= 0.35)
      .sort((a, b) => a.distance - b.distance);
    targetCharacter = candidates.length ? candidates[0].character : null;
  }

  if (!targetCharacter) return;
  const bounds = new THREE.Box3().setFromObject(targetCharacter.model);
  orbitTarget.copy(bounds.getCenter(new THREE.Vector3()));
  orbitingCharacter = true;
  const offset = camera.position.clone().sub(orbitTarget);
  cameraDistance = offset.length();
  cameraYaw = Math.atan2(offset.x, offset.z);
  cameraPitch = THREE.MathUtils.clamp(
    Math.asin(offset.y / cameraDistance),
    -Math.PI * 0.47,
    Math.PI * 0.47
  );
  updateCameraOrientation();
}

function isEditableTarget(target) {
  return target instanceof HTMLElement
    && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

const mouseDrag = { pointerId: null, button: null, x: 0, y: 0 };
renderer.domElement.style.touchAction = "none";

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
  event.preventDefault();
  mouseDrag.pointerId = event.pointerId;
  mouseDrag.button = event.button;
  mouseDrag.x = event.clientX;
  mouseDrag.y = event.clientY;
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener("pointermove", (event) => {
  if (event.pointerId !== mouseDrag.pointerId) return;
  const deltaX = event.clientX - mouseDrag.x;
  const deltaY = event.clientY - mouseDrag.y;
  mouseDrag.x = event.clientX;
  mouseDrag.y = event.clientY;
  const fastMultiplier = event.shiftKey ? CAMERA_FAST_MULTIPLIER : 1;

  if (mouseDrag.button === 0) {
    cameraYaw -= deltaX * CAMERA_MOUSE_SENSITIVITY * fastMultiplier;
    cameraPitch = THREE.MathUtils.clamp(
      cameraPitch + deltaY * CAMERA_MOUSE_SENSITIVITY * fastMultiplier,
      -Math.PI * 0.47,
      Math.PI * 0.47
    );
    updateCameraOrientation();
  } else {
    const panSpeed = cameraDistance * CAMERA_MOUSE_SENSITIVITY * fastMultiplier;
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    orbitTarget.addScaledVector(right, -deltaX * panSpeed);
    orbitTarget.addScaledVector(camera.up, deltaY * panSpeed);
    updateCameraOrientation();
  }
});

function stopMouseDrag(event) {
  if (event.pointerId !== mouseDrag.pointerId) return;
  mouseDrag.pointerId = null;
  mouseDrag.button = null;
}

renderer.domElement.addEventListener("pointerup", stopMouseDrag);
renderer.domElement.addEventListener("pointercancel", stopMouseDrag);
renderer.domElement.addEventListener("lostpointercapture", stopMouseDrag);
renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) return;
  if (event.key === "Shift") {
    pressedKeys.add("shift");
    return;
  }
  const key = event.key.toLowerCase();
  if (["w", "a", "s", "d", "e", "q", "o", "p", "k", "l", "n", "m", "x", "c"].includes(key)) {
    event.preventDefault();
    pressedKeys.add(key);
  } else if (event.code === "Digit1" || event.code === "Digit2") {
    event.preventDefault();
    pressedKeys.add(event.code === "Digit1" ? "zoom-in" : "zoom-out");
  } else if (!event.repeat && key === "f") {
    if (orbitingCharacter) {
      orbitingCharacter = false;
    } else {
      focusCharacter();
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Digit1") pressedKeys.delete("zoom-in");
  if (event.code === "Digit2") pressedKeys.delete("zoom-out");
  pressedKeys.delete(event.key.toLowerCase());
});

window.addEventListener("blur", () => pressedKeys.clear());
window.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoomCamera(
    Math.sign(event.deltaY) * CAMERA_ZOOM_STEP,
    event.shiftKey ? CAMERA_FAST_MULTIPLIER : 1
  );
}, { passive: false });

function updateCamera(delta) {
  const movementSpeed = CAMERA_MOVE_SPEED * getMovementMultiplier() * delta;
  const rotationSpeed = CAMERA_ROTATION_SPEED * getMovementMultiplier();
  const zoomSpeed = CAMERA_ZOOM_SPEED * delta;
  const fovDirection = Number(pressedKeys.has("c")) - Number(pressedKeys.has("x"));
  if (fovDirection) {
    camera.fov += fovDirection * CAMERA_FOV_SPEED * getMovementMultiplier() * delta;
    camera.updateProjectionMatrix();
  }
  if (pressedKeys.has("zoom-in")) zoomCamera(-zoomSpeed);
  if (pressedKeys.has("zoom-out")) zoomCamera(zoomSpeed);
  if (orbitingCharacter) {
    if (pressedKeys.has("w")) zoomCamera(-movementSpeed);
    if (pressedKeys.has("s")) zoomCamera(movementSpeed);
    if (pressedKeys.has("a")) cameraYaw -= rotationSpeed * delta;
    if (pressedKeys.has("d")) cameraYaw += rotationSpeed * delta;
    if (pressedKeys.has("e")) cameraPitch = Math.min(cameraPitch + rotationSpeed * delta, Math.PI * 0.47);
    if (pressedKeys.has("q")) cameraPitch = Math.max(cameraPitch - rotationSpeed * delta, -Math.PI * 0.47);
  } else {
    const movement = new THREE.Vector3();
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    if (pressedKeys.has("w")) movement.add(forward);
    if (pressedKeys.has("s")) movement.sub(forward);
    if (pressedKeys.has("d")) movement.add(right);
    if (pressedKeys.has("a")) movement.sub(right);
    if (movement.lengthSq()) {
      orbitTarget.addScaledVector(movement.normalize(), movementSpeed);
    }
    if (pressedKeys.has("e")) orbitTarget.y += movementSpeed;
    if (pressedKeys.has("q")) orbitTarget.y -= movementSpeed;
  }

  if (pressedKeys.has("o")) cameraPitch = Math.min(cameraPitch + rotationSpeed * delta, Math.PI * 0.47);
  if (pressedKeys.has("p")) cameraPitch -= rotationSpeed * delta;
  if (pressedKeys.has("k")) cameraYaw -= rotationSpeed * delta;
  if (pressedKeys.has("l")) cameraYaw += rotationSpeed * delta;
  if (pressedKeys.has("n")) cameraRoll += rotationSpeed * delta;
  if (pressedKeys.has("m")) cameraRoll -= rotationSpeed * delta;
  updateCameraOrientation();
}

function animateRain(delta) {
  for (let i = 0; i < rainPositions.length; i += 3) {
    rainPositions[i + 1] -= delta * (3.4 + (i % 7) * 0.12);
    rainPositions[i] += delta * 0.24;
    if (rainPositions[i + 1] < -0.4) {
      rainPositions[i + 1] = 10 + Math.random() * 3;
      rainPositions[i] = (Math.random() - 0.5) * 24;
    }
  }
  scene.getObjectByName("Rain").geometry.attributes.position.needsUpdate = true;
}

function render() {
  requestAnimationFrame(render);
  const delta = Math.min(clock.getDelta(), 0.05);
  updateCamera(delta);
  updateHouseWallVisibility();
  animateRain(delta);
  renderer.render(scene, camera);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

window.addEventListener("resize", resize);
render();