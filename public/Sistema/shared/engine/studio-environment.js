import {
  BackSide, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry,
  PMREMGenerator, Scene, ShaderMaterial, SphereGeometry,
} from '../vendor/three.module.js';

// Low-frequency environment for the garden's macro studies. Bake once per scene.
export function createStudioEnvironment(renderer) {
  const time = document.documentElement.dataset.gardenTime;
  const sky = time === 'crepusculo' ? 0x7e8ba9 : time === 'dourada' ? 0xe8cfa9 : 0xc8dce7;
  const ground = time === 'dourada' ? 0x544c37 : 0x485542;
  const scene = new Scene();
  const dome = new Mesh(new SphereGeometry(18, 20, 12), new ShaderMaterial({
    side: BackSide,
    uniforms: { sky: { value: new Color(sky) }, ground: { value: new Color(ground) } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sky;
      uniform vec3 ground;
      varying vec3 direction;
      void main() {
        float elevation = normalize(direction).y;
        vec3 color = mix(ground, sky, smoothstep(-0.32, 0.70, elevation));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }));
  const lightCard = new Mesh(new PlaneGeometry(5, 3), new MeshBasicMaterial({
    color: new Color(time === 'dourada' ? 0xffdfab : 0xeaf6ff).multiplyScalar(2.2),
    side: DoubleSide,
  }));
  lightCard.position.set(-3.6, 5.5, 2.2);
  lightCard.lookAt(0, 0, 0);
  scene.add(dome, lightCard);
  const pmrem = new PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(scene, 0.055, 0.1, 40);
  } finally {
    pmrem.dispose();
    dome.geometry.dispose();
    dome.material.dispose();
    lightCard.geometry.dispose();
    lightCard.material.dispose();
  }
}
