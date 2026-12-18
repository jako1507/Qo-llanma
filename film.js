import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { anatomy } from './anatomy.js';

const story = require('./story.json');

let scene, camera, renderer, composer, controls;
let manA = null;
let particles = [];
let shockwaves = [];
let clock = new THREE.Clock();
let currentSceneIndex = 0;
let isSlowMotion = false;
let slowMotionFactor = 1.0;

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111111);
  scene.fog = new THREE.Fog(0x111111, 10, 50);

  camera = new THREE.PerspectiveCamera(45, 1920 / 1080, 0.1, 100);
  camera.position.set(0, 1.6, 3);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(1920, 1080);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
  directionalLight.position.set(5, 10, 7);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  scene.add(directionalLight);

  const fillLight = new THREE.DirectionalLight(0x4444ff, 0.3);
  fillLight.position.set(-5, 5, -5);
  scene.add(fillLight);

  // Post-processing
  composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(1920, 1080),
    0.5, // strength
    0.4, // radius
    0.85 // threshold
  );
  composer.addPass(bloomPass);

  // Load character
  const loader = new GLTFLoader();
  loader.load('models/manA.glb', (gltf) => {
    manA = gltf.scene;
    manA.position.set(0, 0, 0);
    manA.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    scene.add(manA);
    setupAnatomy();
  });

  // Floor
  const floorGeometry = new THREE.PlaneGeometry(20, 20);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Start animation loop
  animate();
}

function setupAnatomy() {
  // Initialize anatomy system from anatomy.js
  anatomy.init(scene, manA);
}

function updateCamera(sceneData, timeInScene, sceneDuration) {
  const t = timeInScene / sceneDuration;
  const start = sceneData.camera.start;
  const end = sceneData.camera.end;

  // Interpolate position
  const pos = new THREE.Vector3(
    THREE.MathUtils.lerp(start.position[0], end.position[0], t),
    THREE.MathUtils.lerp(start.position[1], end.position[1], t),
    THREE.MathUtils.lerp(start.position[2], end.position[2], t)
  );

  // Interpolate target
  const target = new THREE.Vector3(
    THREE.MathUtils.lerp(start.target[0], end.target[0], t),
    THREE.MathUtils.lerp(start.target[1], end.target[1], t),
    THREE.MathUtils.lerp(start.target[2], end.target[2], t)
  );

  // Apply orbit if defined
  if (sceneData.camera.orbit) {
    const orbit = sceneData.camera.orbit;
    const angle = t * Math.PI * 2 * orbit.speed;
    const offsetX = Math.cos(angle) * orbit.radius;
    const offsetZ = Math.sin(angle) * orbit.radius;
    pos.x += offsetX;
    pos.z += offsetZ;
  }

  camera.position.copy(pos);
  camera.lookAt(target);
}

function updateAnatomy(sceneData, timeInScene) {
  if (!anatomy) return;

  const { skinOpacity, xray, highlight } = sceneData.anatomy;
  anatomy.setSkinOpacity(skinOpacity);
  anatomy.setXray(xray);

  if (highlight) {
    anatomy.setHighlight(highlight.organs, highlight.color, highlight.pulseSpeed);
  } else {
    anatomy.clearHighlight();
  }
}

function createParticleFlow(source, target, color, density) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(1000 * 3);
  const colors = new Float32Array(1000 * 3);
  const colorObj = new THREE.Color(color);

  for (let i = 0; i < 1000; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 0.5;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 0.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    colors[i * 3] = colorObj.r;
    colors[i * 3 + 1] = colorObj.g;
    colors[i * 3 + 2] = colorObj.b;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.02,
    vertexColors: true,
    transparent: true,
    opacity: density
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);
  particles.push({ points, source, target, speed: 160 });
}

function createShockwave(origin, target, color, intensity) {
  const geometry = new THREE.SphereGeometry(0.1, 32, 32);
  const material = new THREE.MeshBasicMaterial({
    color: color,
    transparent: true,
    opacity: intensity,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(origin);
  scene.add(mesh);
  shockwaves.push({ mesh, target, intensity, startTime: clock.getElapsedTime() });
}

function updateEffects(sceneData, timeInScene) {
  // Clear old effects if scene changed
  if (currentSceneIndex !== story.scenes.findIndex(s => s.id === sceneData.id)) {
    particles.forEach(p => scene.remove(p.points));
    particles = [];
    shockwaves.forEach(s => scene.remove(s.mesh));
    shockwaves = [];
    currentSceneIndex = story.scenes.findIndex(s => s.id === sceneData.id);
  }

  // Create effects if not already created
  if (sceneData.effects) {
    sceneData.effects.forEach(effect => {
      if (effect.type === 'particle_flow' && particles.length === 0) {
        createParticleFlow(effect.source, effect.target, effect.color, effect.density);
      }
      if (effect.type === 'shockwave' && shockwaves.length === 0) {
        const origin = new THREE.Vector3(0, 1.5, 0); // Approximate eustachian tube position
        createShockwave(origin, effect.target, effect.color, effect.intensity);
      }
    });
  }

  // Update particles
  particles.forEach(p => {
    const positions = p.points.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 3) {
      positions[i + 1] += 0.01; // Move upward
      if (positions[i + 1] > 0.5) {
        positions[i + 1] = -0.5;
      }
    }
    p.points.geometry.attributes.position.needsUpdate = true;
  });

  // Update shockwaves
  const now = clock.getElapsedTime();
  shockwaves.forEach(s => {
    const elapsed = now - s.startTime;
    const scale = 1 + elapsed * 2;
    s.mesh.scale.set(scale, scale, scale);
    s.mesh.material.opacity = Math.max(0, s.intensity - elapsed * 0.5);
    if (s.mesh.material.opacity <= 0) {
      scene.remove(s.mesh);
    }
  });
  shockwaves = shockwaves.filter(s => s.mesh.material.opacity > 0);
}

function updateSlowMotion(sceneData) {
  if (sceneData.effects) {
    const slowMotionEffect = sceneData.effects.find(e => e.type === 'slow_motion');
    if (slowMotionEffect) {
      isSlowMotion = true;
      slowMotionFactor = slowMotionEffect.factor;
    } else {
      isSlowMotion = false;
      slowMotionFactor = 1.0;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta() * slowMotionFactor;
  const elapsed = clock.getElapsedTime();

  // Find current scene
  let currentScene = story.scenes[0];
  for (const sceneData of story.scenes) {
    if (elapsed >= sceneData.start && elapsed < sceneData.end) {
      currentScene = sceneData;
      break;
    }
  }

  // Update camera
  const timeInScene = elapsed - currentScene.start;
  const sceneDuration = currentScene.end - currentScene.start;
  updateCamera(currentScene, timeInScene, sceneDuration);

  // Update anatomy
  updateAnatomy(currentScene, timeInScene);

  // Update effects
  updateEffects(currentScene, timeInScene);

  // Update slow motion
  updateSlowMotion(currentScene);

  // Render
  composer.render();
}

// Start
init();

// Handle resize
window.addEventListener('resize', () => {
  camera.aspect = 1920 / 1080;
  camera.updateProjectionMatrix();
  renderer.setSize(1920, 1080);
  composer.setSize(1920, 1080);
});