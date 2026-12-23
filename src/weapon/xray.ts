/** Материалы X-Ray: корпус светится по Френелю без записи глубины, внутренности пишут глубину и рисуются первыми. */
import { AdditiveBlending, Color, FrontSide, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';

const VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV;
#include <common>
void main(){
  vec4 p=vec4(position,1.0); vec3 n=normal;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  vec4 mv=modelViewMatrix*p; vN=normalMatrix*n; vV=-mv.xyz; gl_Position=projectionMatrix*mv;
}`;

export interface XrayMaterials { shell: ShaderMaterial; inner: ShaderMaterial; setProgress(t: number): void; setAccent(c: Color): void }

export function createXrayMaterials(): XrayMaterials {
  const uT = { value: 0 };
  const uA = { value: new Color('#66ccff') };
  const shell = new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.common), uT, uA }, vertexShader: VERT, transparent: true, depthWrite: false, blending: AdditiveBlending, side: FrontSide,
    fragmentShader: /* glsl */ `#define sat(x) clamp(x,0.0,1.0)
      varying vec3 vN; varying vec3 vV; uniform float uT; uniform vec3 uA;
      void main(){ float f=1.0-abs(dot(normalize(vN),normalize(vV))); float r=pow(f,2.6); vec3 c=mix(vec3(.55,.75,1.0),uA,.45); gl_FragColor=vec4(c*(.022+r*.62)*uT,1.0); }`,
  });
  const inner = new ShaderMaterial({
    uniforms: { uT, uA }, vertexShader: VERT, transparent: true, depthWrite: true, side: FrontSide,
    fragmentShader: /* glsl */ `#define sat(x) clamp(x,0.0,1.0)
      varying vec3 vN; varying vec3 vV; uniform float uT; uniform vec3 uA;
      void main(){ vec3 n=normalize(vN), v=normalize(vV); float f=1.0-sat(dot(n,v)); float l=.35+.65*sat(dot(n,normalize(vec3(.3,.9,.5)))); vec3 b=mix(uA,vec3(1.0,.72,.38),.55); vec3 c=b*(l*.55+pow(f,2.2)*1.9); gl_FragColor=vec4(c,smoothstep(.25,.75,uT)); }`,
  });
  return { shell, inner, setProgress: (t) => { uT.value = t; }, setAccent: (c) => { uA.value.copy(c); } };
}
