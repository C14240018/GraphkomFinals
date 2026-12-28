// Camera defaults and shot presets are intentionally kept together so they are
// easy to tweak without hunting through the scene setup.
const CAMERA_DEFAULTS = {
  position: new THREE.Vector3(12.5, 7.5, 14.5),
  target: new THREE.Vector3(-1, 1.2, 1),
  fov: 45,
};

const SHOTS = {
  wide: { position: [12.5, 7.5, 14.5], target: [-1, 1.2, 1], fov: 45 },
  portrait: { position: [-0.8, 3.3, 5.5], target: [-0.7, 1.2, -1.8], fov: 38 },
  profile: { position: [-7.8, 3.2, 8.2], target: [-5.9, 1.1, 6.3], fov: 38 },
  reset: {
    position: CAMERA_DEFAULTS.position.toArray(),
    target: CAMERA_DEFAULTS.target.toArray(),
    fov: CAMERA_DEFAULTS.fov,
  },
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

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.target.copy(CAMERA_DEFAULTS.target);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 3.5;
controls.maxDistance = 18;
controls.minPolarAngle = 0.28;
controls.maxPolarAngle = Math.PI * 0.49;
controls.enablePan = true;

const clock = new THREE.Clock();
let cameraTransition = null;
let cameraTour = null;
let rainPositions;

function addMesh(geometry, material, parent, position, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(position[0], position[1], position[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const characterStatus = document.querySelector("#character-status");
// Change each character's position below with [X, Y, Z] coordinates.
const characters = [
  {
    name: "Spider-Man",
    format: "glb",
    position: [13, -1.3047622442245483, -1.35],
    modelPath: "./spiderman/spider-man-no-way-home-suit-aka-peter-parker/source/untitled/",
    texturePath: "./spiderman/spider-man-no-way-home-suit-aka-peter-parker/source/untitled/",
    file: "spiderman_rigged.glb",
  },
  {
    name: "Doctor Octopus",
    format: "glb",
    position: [15, -1.3047622442245483, -1.35],
    modelPath: "./characters_glb/",
    texturePath: "./characters_glb/",
    file: "doc_ock.glb",
  },
  {
    name: "Electro",
    format: "glb",
    position: [-5.9, -1.3047622442245483, 6.3],
    modelPath: "./characters_glb/",
    texturePath: "./characters_glb/",
    file: "electro.glb",
  },
  {
    name: "Norman Osborn",
    format: "glb",
    position: [15, -1.3047622442245483, -1.35],
    modelPath: "./characters_glb/",
    texturePath: "./characters_glb/",
    file: "green_goblin.glb",
  },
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
  scene.add(model);
}

function updateCharacterStatus() {
  const ready = characters.filter((character) => character.status === "ready").length;
  const loading = characters.some((character) => character.status === "loading");
  const failed = characters.filter((character) => character.status === "failed");
  characterStatus.textContent = failed.length
    ? `${ready} / ${characters.length} READY · ${failed.length} FAILED`
    : loading
      ? `${ready} / ${characters.length} LOADING`
      : `${ready} / ${characters.length} READY`;
  characterStatus.title = failed
    .map((character) => `${character.name}: ${character.error}`)
    .join("\n");
}

characters.forEach((character) => {
  character.status = "loading";
  const manager = createCharacterManager(character.texturePath, character.textureAliases);
  const onLoaded = (model) => {
    try {
      placeCharacter(model, character);
      character.status = "ready";
    } catch (error) {
      console.error(`Could not place ${character.name}`, error);
      character.status = "failed";
      character.error = error.message || String(error);
    }
    updateCharacterStatus();
  };
  const onError = (error) => {
    console.error(`Could not load ${character.name}`, error);
    character.status = "failed";
    character.error = error && error.message
      ? error.message
      : error && error.target
        ? `${error.target.status || ""} ${error.target.statusText || error.type || ""}`.trim()
        : String(error || "Unknown loading error");
    updateCharacterStatus();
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
updateCharacterStatus();

const HOUSE_SCALE = 1.5;
// Change these coordinates to move the house: X = left/right, Y = up/down, Z = forward/back.
const HOUSE_POSITION = [0, 0, 0];

function loadHouse() {
  new THREE.GLTFLoader().load(
    "./House/house.glb",
    (gltf) => {
      const house = gltf.scene;
      house.name = "House";
      house.scale.setScalar(HOUSE_SCALE);
      house.position.set(HOUSE_POSITION[0], HOUSE_POSITION[1], HOUSE_POSITION[2]);
      house.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
      });
      scene.add(house);
      updateHouseStatus(true);
    },
    undefined,
    (error) => {
      console.error("Could not load the house GLB", error);
      updateHouseStatus(false);
    }
  );
}

function updateHouseStatus(loaded) {
  if (loaded) {
    characterStatus.title = "House scene loaded from the GLB export";
  } else {
    characterStatus.textContent = "HOUSE FAILED";
  }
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

const sliders = {
  x: document.querySelector("#camera-x"),
  y: document.querySelector("#camera-y"),
  z: document.querySelector("#camera-z"),
  fov: document.querySelector("#camera-fov"),
};
const outputs = {
  x: document.querySelector("#camera-x-value"),
  y: document.querySelector("#camera-y-value"),
  z: document.querySelector("#camera-z-value"),
  fov: document.querySelector("#camera-fov-value"),
};
const shotButtons = [...document.querySelectorAll("[data-shot]")];
const playButton = document.querySelector("#play-shot");
const playLabel = playButton.querySelector(".play-label");
const playIcon = playButton.querySelector(".play-icon");

function updateCameraReadout() {
  ["x", "y", "z"].forEach((axis) => {
    const value = camera.position[axis];
    sliders[axis].value = String(value);
    outputs[axis].value = value.toFixed(1);
    outputs[axis].textContent = value.toFixed(1);
  });
  sliders.fov.value = String(camera.fov);
  outputs.fov.value = `${Math.round(camera.fov)}°`;
  outputs.fov.textContent = `${Math.round(camera.fov)}°`;
}

function updateActiveShot(name) {
  shotButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.shot === name));
  });
}

function stopCameraTour() {
  cameraTour = null;
  controls.enabled = true;
  playButton.setAttribute("aria-pressed", "false");
  playLabel.textContent = "Play camera move";
  playIcon.innerHTML = "&#9654;";
}

function stopCameraTransition() {
  cameraTransition = null;
}

function moveToShot(name) {
  const shot = SHOTS[name];
  if (!shot) return;
  stopCameraTour();
  const targetPosition = new THREE.Vector3(...shot.position);
  const targetLookAt = new THREE.Vector3(...shot.target);
  cameraTransition = {
    startPosition: camera.position.clone(),
    endPosition: targetPosition,
    startTarget: controls.target.clone(),
    endTarget: targetLookAt,
    startFov: camera.fov,
    endFov: shot.fov,
    elapsed: 0,
    duration: 0.85,
  };
  updateActiveShot(name);
}

shotButtons.forEach((button) => {
  button.addEventListener("click", () => moveToShot(button.dataset.shot));
});

Object.entries(sliders).forEach(([axis, slider]) => {
  slider.addEventListener("input", () => {
    stopCameraTour();
    stopCameraTransition();
    if (axis === "fov") {
      camera.fov = Number(slider.value);
      camera.updateProjectionMatrix();
    } else {
      camera.position[axis] = Number(slider.value);
      camera.lookAt(controls.target);
      controls.update();
    }
    updateActiveShot("");
    updateCameraReadout();
  });
});

controls.addEventListener("start", () => {
  stopCameraTransition();
  if (cameraTour) stopCameraTour();
  updateActiveShot("");
});
controls.addEventListener("change", updateCameraReadout);

playButton.addEventListener("click", () => {
  if (cameraTour) {
    stopCameraTour();
    return;
  }
  stopCameraTransition();
  updateActiveShot("");
  cameraTour = {
    elapsed: 0,
    duration: 18,
    startFov: camera.fov,
    path: new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(12.5, 7.5, 14.5),
        new THREE.Vector3(6.5, 4.2, 7.5),
        new THREE.Vector3(-0.8, 3.3, 4.5),
        new THREE.Vector3(-0.8, 3.1, -5.5),
        new THREE.Vector3(-7.8, 3.2, 7.8),
        new THREE.Vector3(12.5, 7.5, 14.5),
      ],
      false,
      "centripetal"
    ),
  };
  controls.enabled = false;
  playButton.setAttribute("aria-pressed", "true");
  playLabel.textContent = "Pause camera move";
  playIcon.innerHTML = "&#10074;&#10074;";
});

function animateCamera(delta) {
  if (cameraTransition) {
    const transition = cameraTransition;
    transition.elapsed += delta;
    const linear = Math.min(transition.elapsed / transition.duration, 1);
    const eased = linear * linear * (3 - 2 * linear);
    camera.position.lerpVectors(transition.startPosition, transition.endPosition, eased);
    controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);
    camera.fov = THREE.MathUtils.lerp(transition.startFov, transition.endFov, eased);
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    if (linear >= 1) cameraTransition = null;
    updateCameraReadout();
  }

  if (cameraTour) {
    cameraTour.elapsed += delta;
    const progress = (cameraTour.elapsed % cameraTour.duration) / cameraTour.duration;
    cameraTour.path.getPointAt(progress, camera.position);
    camera.lookAt(0, 1.78 + Math.sin(progress * Math.PI * 2) * 0.08, 0);
    camera.fov = THREE.MathUtils.lerp(
      cameraTour.startFov,
      38 + Math.sin(progress * Math.PI * 2) * 4,
      Math.min(progress * 3, 1)
    );
    camera.updateProjectionMatrix();
    updateCameraReadout();
  }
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
  animateCamera(delta);
  animateRain(delta);
  controls.update();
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
updateCameraReadout();
render();