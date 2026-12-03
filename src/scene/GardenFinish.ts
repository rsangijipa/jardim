import * as THREE from 'three';

// Four depth taps share the color samples for contact shading and soft highlights.
export class GardenFinish {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size = new THREE.Vector2();
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly material = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      texel: { value: new THREE.Vector2() },
      zNear: { value: 0.04 },
      zFar: { value: 260 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 texel;
      uniform float zNear;
      uniform float zFar;
      varying vec2 vUv;

      float linearDepth(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        return zNear * zFar / (zFar - d * (zFar - zNear));
      }

      void tap(vec2 offset, float center, inout float occlusion, inout vec3 glow) {
        vec2 uv = vUv + offset * texel;
        float depth = linearDepth(uv);
        float separation = center - depth;
        occlusion += smoothstep(0.015, 0.11, separation) * (1.0 - smoothstep(0.17, 0.44, separation));
        glow += max(vec3(0.0), texture2D(tColor, uv).rgb - vec3(1.05));
      }

      void main() {
        vec3 color = texture2D(tColor, vUv).rgb;
        float depth = linearDepth(vUv);
        float occlusion = 0.0;
        vec3 glow = vec3(0.0);
        tap(vec2(2.0, 1.0), depth, occlusion, glow);
        tap(vec2(-1.0, 2.0), depth, occlusion, glow);
        tap(vec2(-2.0, -1.0), depth, occlusion, glow);
        tap(vec2(1.0, -2.0), depth, occlusion, glow);
        color *= 1.0 - 0.085 * occlusion * (1.0 - smoothstep(5.0, 28.0, depth));
        color += min(glow, vec3(2.0)) * 0.065;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  constructor() {
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    screen.frustumCulled = false;
    this.scene.add(screen);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, enabled: boolean): number {
    if (!enabled) {
      if (this.target) {
        this.target.dispose();
        this.target = null;
      }
      renderer.render(scene, camera);
      return renderer.info.render.calls;
    }

    renderer.getDrawingBufferSize(this.size);
    const scale = Math.min(1, Math.sqrt(1_800_000 / (this.size.x * this.size.y)));
    const width = Math.max(1, Math.floor(this.size.x * scale));
    const height = Math.max(1, Math.floor(this.size.y * scale));
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(width, height, {
        type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
        depthTexture: new THREE.DepthTexture(width, height),
      });
    } else if (this.target.width !== width || this.target.height !== height) {
      this.target.setSize(width, height);
    }

    this.material.uniforms.tColor.value = this.target.texture;
    this.material.uniforms.tDepth.value = this.target.depthTexture;
    this.material.uniforms.texel.value.set(1 / width, 1 / height);
    this.material.uniforms.zNear.value = camera.near;
    this.material.uniforms.zFar.value = camera.far;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    const calls = renderer.info.render.calls;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
    return calls + renderer.info.render.calls;
  }
}
