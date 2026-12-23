// Isı görüşü: dünya soğuk maviye döner, canlılar (1. katman) duvarların arkasından bile sıcak renkte görünür
import * as THREE from 'three';

export class Heat {
  constructor() {
    this.k = 0; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cold = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'varying vec2 v; uniform float k; void main(){ vec3 c=mix(vec3(1.),vec3(.14,.2,.52)*(1.-.35*dot(v,v)*.5),k); gl_FragColor=vec4(c,1.); }',
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.cold); q.frustumCulled = false; this.scene.add(q);
    this.hot = new THREE.ShaderMaterial({
      transparent: true, uniforms: { k: { value: 0 } },
      vertexShader: `varying vec3 n; varying vec3 e;
        void main(){ vec4 p=vec4(position,1.); vec3 m=normal;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p; m=mat3(instanceMatrix)*m;
        #endif
        vec4 q=modelViewMatrix*p; n=normalize(normalMatrix*m); q.xyz+=n*max(0.,-q.z-18.)*.0045; /* uzaktaki de seçilsin */ e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }`,
      fragmentShader: 'varying vec3 n; varying vec3 e; uniform float k; void main(){ float f=abs(dot(normalize(n),normalize(e))); vec3 c=mix(vec3(.93,.1,.16),vec3(1.,.55,.08),smoothstep(.1,.55,f)); c=mix(c,vec3(1.,.95,.55),smoothstep(.55,.98,f)); gl_FragColor=vec4(c,k); }',
    });
  }
  // on: 0..1
  render(r, scene, cam, on, dt) {
    this.k += (on - this.k) * (1 - Math.exp(-14 * dt)); r.render(scene, cam); if (this.k < 0.02) return;
    this.cold.uniforms.k.value = this.k; this.hot.uniforms.k.value = this.k;
    const auto = r.autoClear, mask = cam.layers.mask; r.autoClear = false; r.render(this.scene, this.cam); r.clearDepth();
    cam.layers.set(1); scene.overrideMaterial = this.hot; r.render(scene, cam); scene.overrideMaterial = null; cam.layers.mask = mask; r.autoClear = auto;
  }
}
