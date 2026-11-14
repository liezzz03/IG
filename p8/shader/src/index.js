import * as THREE from "three";

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.Camera();

const uniforms = {
  u_time: { value: 0 },
  u_resolution: { value: new THREE.Vector2() },
};

const material = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: `
    void main() {
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
    fragmentShader: `
    uniform vec2 u_resolution;
    uniform float u_time;
    void main(){
      vec2 p=(gl_FragCoord.xy*2.-u_resolution)/u_resolution.y;
      float r=length(p);
      float s=step(r,.8);
      float x=(abs(p.x)+abs(p.y))*12.+u_time*.9*(1.-2.*s)+s*.5;
      vec3 c=vec3(smoothstep(.2,.3,abs(fract(x)-.5)));
      gl_FragColor=vec4(r<.012?vec3(1,0,0):c,1);
    }`,
});

scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

const clock = new THREE.Clock();

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.getDrawingBufferSize(uniforms.u_resolution.value);
}
window.addEventListener("resize", resize);
resize();

renderer.setAnimationLoop(() => {
  uniforms.u_time.value = clock.getElapsedTime();
  renderer.render(scene, camera);
});
