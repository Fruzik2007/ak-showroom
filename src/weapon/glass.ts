/** Стёкла прицелов, коллиматорная метка без параллакса, линза с картинкой 8x. */
import { Color, DoubleSide, Matrix3, Matrix4, MeshBasicMaterial, ShaderMaterial, Vector3, type Material, type Texture } from 'three';

export interface GlassSet {
  pick(name: string): Material;
  holo: ShaderMaterial; ocular: ShaderMaterial; objective: ShaderMaterial; flash: ShaderMaterial; bulb: MeshBasicMaterial; laser: MeshBasicMaterial;
}

const VERT = /* glsl */ `
varying vec3 vN,vW,vL;
void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;

export function createGlass(): GlassSet {
  // метка живёт на бесконечности: направление взгляда переводится в оси оружия, поэтому она всегда смотрит туда же, куда ствол
  const holo = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uInv: { value: new Matrix3() }, uCol: { value: new Color('#ff2a00') }, uOn: { value: 1 } }, vertexShader: VERT,
    fragmentShader: /* glsl */ `varying vec3 vN,vW,vL; uniform mat3 uInv; uniform vec3 uCol; uniform float uOn;
      void main(){ vec3 d=normalize(vW-cameraPosition); vec3 l=uInv*d; float f=pow(1.0-abs(dot(d,vN)),3.0); vec3 c=vec3(.012,.080,.090)+vec3(.20,.46,.52)*f*.30; float a=.16+f*.35;
        if(l.x>0.0){ vec2 p=l.zy/l.x*1000.0; float r=length(p); float px=max(fwidth(r),.02); // размеры в тысячных: кольцо 26, точка 2, четыре риски от 21 до 34
          float ring=1.0-smoothstep(.75,.75+px*1.4,abs(r-26.0)); float dot_=1.0-smoothstep(2.0,2.0+px*1.4,r); vec2 q=abs(p); float t=(1.0-smoothstep(.75,.75+px*1.4,min(q.x,q.y)))*smoothstep(21.0-px,21.0,r)*(1.0-smoothstep(34.0,34.0+px,r)); float m=max(max(ring,dot_),t); float g=exp(-abs(r-26.0)*.45)*.09+exp(-r*.35)*.16; c+=uCol*(m*2.1+g)*uOn; a=max(a,m*uOn); }
        gl_FragColor=vec4(c,a); }`,
  });
  const ocular = new ShaderMaterial({
    side: DoubleSide, uniforms: { tScene: { value: null as Texture | null }, uInv: { value: new Matrix4() }, uOn: { value: 0 }, uC: { value: new Vector3(-0.085, 0.036, 0) }, uTan: { value: 0.05 }, uR: { value: 0.0152 } }, 
    // край диска уходит под стенку трубки: за линзой видна чернота, а не ангар
    vertexShader: /* glsl */ `
varying vec3 vN,vW,vL; uniform vec3 uC;
void main(){ vec3 p=position; vec2 q=p.zy-uC.zy; float l=length(q); if(l>.0148) p.zy=uC.zy+q/l*.0190; vL=p; vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vN,vW,vL; uniform sampler2D tScene; uniform mat4 uInv; uniform float uOn,uR; uniform vec3 uC;
      void main(){ vec2 p=(vL.zy-uC.zy)/uR; float r=length(p); if(r>1.0){ gl_FragColor=vec4(vec3(.003),1.0); return; } vec3 d=normalize(vW-cameraPosition); float f=pow(1.0-abs(dot(d,vN)),2.0);
        vec3 eye=(uInv*vec4(cameraPosition,1.0)).xyz; vec2 off=(eye.zy-uC.zy)/uR; // смещение глаза даёт тень на краю, как в настоящей оптике
        vec3 dark=vec3(.004,.006,.008)+vec3(.16,.10,.26)*f*.25+vec3(.02,.05,.04)*smoothstep(.6,0.0,length(p-vec2(.25,.3)));
        vec2 uv=p*.5+.5; vec3 img=texture2D(tScene,uv).rgb; float e=smoothstep(1.0,.90,r)*smoothstep(1.02,.80,length(p+off*.55));
        float px=max(fwidth(p.x),.0008); vec2 q=abs(p); float w=px*.9; float line=max(1.0-smoothstep(w,w*2.2,q.x),1.0-smoothstep(w,w*2.2,q.y)); float thick=max(step(q.y,.012)*step(.42,q.x),step(q.x,.012)*step(.42,q.y)*step(p.y,.0)); float gap=step(.018,r);
        float tick=0.0; for(int i=1;i<=5;i++){ float y=-float(i)*.075; tick=max(tick,step(abs(p.y-y),px*1.2)*step(q.x,.040-float(i)*.004)); } float m=max(max(line*gap,thick),tick); img=mix(img,vec3(0.0),m*.92); img+=vec3(1.2,.08,.03)*(1.0-smoothstep(.006,.006+px*1.5,r));
        gl_FragColor=vec4(mix(dark,img*e,uOn),1.0); }`,
  });
  const coat = (tint: string) => new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: new Color(tint) }, uOn: { value: 0 } }, vertexShader: VERT, side: DoubleSide,
    fragmentShader: /* glsl */ `varying vec3 vN,vW,vL; uniform vec3 uT; uniform float uOn; void main(){ vec3 d=normalize(vW-cameraPosition); vec3 r=reflect(d,vN); float f=.05+.95*pow(1.0-abs(dot(d,vN)),4.0); float sky=smoothstep(.55,.95,r.y)*1.6+smoothstep(.94,.985,dot(r,normalize(vec3(.3,.62,.72))))*5.0; vec3 c=uT*(.05+sky*.45)+vec3(sky)*f; gl_FragColor=vec4(c+vec3(1.0,.94,.82)*uOn*3.0,.62+.3*uOn); }`,
  });
  const objective = coat('#7a3cff');
  const flash = coat('#8fa4b8');
  const bulb = new MeshBasicMaterial({ color: '#2b2a22' });
  const laser = new MeshBasicMaterial({ color: new Color(6, 0.25, 0.12) });
  const map: Record<string, Material> = { glass_holo: holo, glass_ocular: ocular, glass_objective: objective, glass_flash: flash, emit_flash: bulb, glass_laser: laser };
  return { holo, ocular, objective, flash, bulb, laser, pick: (n) => map[n] ?? objective };
}

