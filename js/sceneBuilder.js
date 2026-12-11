import * as THREE from "three";
import { createRenderResolution, mobileRendering } from "./renderPerformance.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/**
 * 构建 3D 纸艺画室舞台：
 * 统一从左上方柔和照明，阴影柔和落向右下方，避免塑料高光与生硬暗影。
 */
export function createStudioScene(container) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    36,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );
  camera.position.set(0.1, 6.3, 10.6);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const resolution = createRenderResolution(renderer, container);
  resolution.resize(container.clientWidth || innerWidth, container.clientHeight || innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.068;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 4.6;
  controls.maxDistance = 21;
  controls.maxPolarAngle = Math.PI * 0.9;
  controls.target.set(0, 0.95, 0);
  controls.update();

  // 柔和漫反射天光，保持马卡龙浅淡清新质感
  const hemiLight = new THREE.HemisphereLight(0xfffaf3, 0xe8dce4, 1.55);
  scene.add(hemiLight);

  // 主光源：统一来自左上方（-X, +Y, +Z），阴影温柔落向右下方
  const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.45);
  keyLight.position.set(-7.5, 11.5, 6.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.setScalar(mobileRendering ? 1024 : 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 32;
  keyLight.shadow.camera.left = -9.5;
  keyLight.shadow.camera.right = 9.5;
  keyLight.shadow.camera.top = 9.5;
  keyLight.shadow.camera.bottom = -9.5;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.radius = 2.6;
  scene.add(keyLight);

  // 右侧极轻微冷调补光，确保阴影处仍保留细腻纸张层次
  const fillLight = new THREE.DirectionalLight(0xebf4fa, 0.52);
  fillLight.position.set(7.0, 5.0, -3.5);
  scene.add(fillLight);

  // 桌面接影平面
  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.ShadowMaterial({ opacity: 0.13 })
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.015;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  // A feathered paper floor below the existing shadow catcher. The edges dissolve
  // into the backdrop even when the camera orbits or looks down.
  const stock = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 stagePoint;
        void main() {
          stagePoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 stagePoint;
        void main() {
          vec2 p = vec2(stagePoint.x, -stagePoint.y);
          float edge = 1.0 - smoothstep(.18, 1.0, length((p - vec2(1.4, 1.0)) / vec2(15., 12.)));
          float pool = exp(-dot(p - vec2(.8, 1.0), p - vec2(.8, 1.0)) / 24.);
          float sheen = exp(-pow((p.x - 3.7) * .20, 2.0) - pow((p.y - 3.) * .34, 2.0));
          vec3 tint = mix(vec3(.810,.660,.564), vec3(.991,.934,.824), .84 * pool);
          tint += vec3(.023,.024,.024) * sheen;
          gl_FragColor = vec4(tint, edge * (.19 + .29 * pool));
          #include <colorspace_fragment>
        }
      `,
    })
  );
  stock.rotation.x = -Math.PI / 2;
  stock.position.y = -.016;
  stock.renderOrder = -2;
  scene.add(stock);
  shadowFloor.renderOrder = -1;

  const backdrop = document.querySelector(".studio-backdrop");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let lastAtmosphere = -Infinity;
  let lastX, lastY;
  document.addEventListener("visibilitychange", () => {
    const mist = backdrop.querySelector(".theater-mist");
    mist.style.animationPlayState = document.hidden ? "paused" : "";
  });

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    resolution.resize(w, h);
  };
  window.addEventListener("resize", onResize);

  const updateAtmosphere = elapsed => {
    if (document.hidden || reduceMotion.matches || elapsed - lastAtmosphere < .08) return;
    lastAtmosphere = elapsed;
    const x = Math.round(Math.sin(controls.getAzimuthalAngle()) * 15);
    const y = Math.round(Math.cos(controls.getPolarAngle()) * -11);
    if (x === lastX && y === lastY) return;
    lastX = x;
    lastY = y;
    backdrop.style.setProperty("--theater-x", `${x}px`);
    backdrop.style.setProperty("--theater-y", `${y}px`);
  };

  return {
    scene,
    camera,
    renderer,
    controls,
    updateAtmosphere,
    resolution,
    keyLight,
  };
}
