/**
 * Материал оружия: MeshPhysicalMaterial, в который встроены карты скина, износ, волна смены скина,
 * растворение для X-Ray и нагрев ствола. Всё управляется uniform-ами, перекомпиляция не нужна.
 */
import { Color, MeshPhysicalMaterial, Vector3, type IUniform, type Texture } from 'three';
import { BASE_WEAR, type SkinDef } from '../config/skins';
import { WEAR_KIND, ZONES, ZONE_COUNT } from '../config/zones';
import type { SkinSet } from '../skins/SkinBaker';

export interface WeaponUniforms extends Record<string, IUniform> {
  tAlbA: IUniform<Texture | null>; tOrmA: IUniform<Texture | null>; tNrmA: IUniform<Texture | null>;
  tAlbB: IUniform<Texture | null>; tOrmB: IUniform<Texture | null>; tNrmB: IUniform<Texture | null>;
  tWear: IUniform<Texture | null>; tId: IUniform<Texture | null>; tDetail: IUniform<Texture | null>;
  uWear: IUniform<number>; uWave: IUniform<number>; uDissolve: IUniform<number>; uHeat: IUniform<number>;
  uKindA: IUniform<number[]>; uKindB: IUniform<number[]>; uBareA: IUniform<Color>; uBareB: IUniform<Color>;
  uEmisA: IUniform<number>; uEmisB: IUniform<number>; uAccent: IUniform<Color>; uCoat: IUniform<Vector3>; uCoatB: IUniform<Vector3>; uHover: IUniform<number>;
}

const PARS = /* glsl */ `
uniform sampler2D tAlbA,tOrmA,tNrmA,tAlbB,tOrmB,tNrmB,tWear,tId,tDetail;
uniform float uWear,uWave,uDissolve,uHeat,uEmisA,uEmisB,uHover; uniform int uKindA[${ZONE_COUNT}]; uniform int uKindB[${ZONE_COUNT}];
uniform vec3 uBareA,uBareB,uAccent,uCoat,uCoatB; uniform mat3 normalMatrix;
float wpHash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 wpBump(vec3 pos, vec3 n, float h, float fd){ vec3 sx=dFdx(pos), sy=dFdy(pos); vec3 r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1)*fd; vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); vec3 r=abs(det)*n-g; float l=dot(r,r); return l>1e-34?r/sqrt(l):n; }
`;

const MAIN = /* glsl */ `
vec4 wt=texture2D(tWear,vUv); vec4 dt=texture2D(tDetail,vUv*9.0); vec4 dt2=texture2D(tDetail,vUv.yx*2.3+0.37);
if(uDissolve>0.0){ float dl=wt.a+(dt2.r-.5)*.05; float fr=1.06-uDissolve*1.12; if(dl>fr) discard; totalEmissiveRadiance+=uAccent*3.0*smoothstep(fr-.012,fr,dl); }
float wvp=wt.a+(dt2.r-.5)*.045; float wf=1.06-uWave*1.14; float sB=smoothstep(wf-.004,wf+.004,wvp);
vec4 kAlb=mix(texture2D(tAlbA,vUv),texture2D(tAlbB,vUv),sB); vec4 kOrm=mix(texture2D(tOrmA,vUv),texture2D(tOrmB,vUv),sB); vec3 kDel=mix(texture2D(tNrmA,vUv).xyz,texture2D(tNrmB,vUv).xyz,sB);
kDel=(kDel*255.0-128.0)/127.0;
int kz=int(texture2D(tId,vUv).r*255.0/20.0+.5); int kind=sB>.5?uKindB[kz]:uKindA[kz]; vec3 bareC=mix(uBareA,uBareB,sB); vec2 kCoat=mix(uCoat.xy,uCoatB.xy,sB); float kIrid=mix(uCoat.z,uCoatB.z,sB);
float w=uWear, gr=dt2.g; float we=w*(1.10-.37*w); // к концу шкалы сколы растут медленнее: скин должен узнаваться и на 100 %
float chip=smoothstep(wt.r-.045,wt.r+.045,we+(dt.r-.5)*.05), scr=smoothstep(wt.g-.05,wt.g+.05,w*.97+(dt.r-.5)*.09+(dt.b-.5)*.05), rst=smoothstep(wt.b-.10,wt.b+.16,we*1.08+(dt.g-.5)*.12);
vec3 kc=kAlb.rgb; float kr=kOrm.g, km=kOrm.b, coat=kOrm.a, irid=1.0, em=kAlb.a, hgt=0.0; float lum=dot(kc,vec3(.3,.59,.11)); float cav=1.0-smoothstep(.35,.95,kOrm.r);
kr+=(dt.r-.5)*.10+(dt2.b-.5)*.05;
float low=smoothstep(0.0,.35,w);
// рельеф берётся из более плавного порога, чем цвет: иначе производные экрана дают лесенку
float hc=smoothstep(wt.r-.16,wt.r+.08,we)*step(.001,w), hs=smoothstep(wt.g-.30,wt.g+.10,w*.97)*step(.001,w);
if(kind==0){
  float b=max(chip,scr*.50); vec3 bc=bareC*(.70+.36*dt.r+.10*dt2.b); kc=mix(kc*mix(1.0,.86,w),bc,b); kr=mix(kr+.12*w*(1.0-b),.30+.16*dt.g,b); km=mix(km,1.0,b); em*=1.0-b; coat*=(1.0-b)*(1.0-.6*w); irid*=1.0-b; hgt-=max(hc*.075,hs*.035);
  float ru=rst*smoothstep(.45,.80,w); vec3 rc=mix(vec3(.23,.085,.030),vec3(.42,.17,.055),dt.g)*(.55+.7*dt2.g); kc=mix(kc,rc,ru*.92); kr=mix(kr,.93,ru); km*=1.0-ru; coat*=1.0-ru; irid*=1.0-ru; em*=1.0-ru; hgt+=ru*.10*dt.g;
}else if(kind==1){
  float b=max(chip,scr*.55); kc*=mix(1.0,.60,smoothstep(.1,1.0,w)*(.6+.6*gr)); kc=mix(kc,vec3(dot(kc,vec3(.33)))*vec3(1.05,1.0,.93),w*.35); coat*=1.0-smoothstep(.04,.55,w+(gr-.5)*.4); kr=mix(kr,.86,smoothstep(.1,.85,w));
  kc=mix(kc,vec3(.36,.24,.145)*(.65+.6*dt.r),b*.72); kr=mix(kr,.88,b); coat*=1.0-b; hgt-=max(hc*.11,hs*.07); kc*=1.0-.55*rst*w;
}else if(kind==2){
  float b=max(chip*.75,scr*.6); kc=mix(kc,vec3(lum)*.6+kc*.4+.035,w*.45); kr=mix(kr,.86,w*.7); kc=mix(kc,mix(kc*1.6+.05,vec3(.34,.34,.33),.55),b*.62); kr=mix(kr,.78,b); km*=1.0-b*.8; coat*=(1.0-b)*(1.0-.75*w); irid*=1.0-b*.9; em*=1.0-b; hgt-=max(hc,hs)*.05; kc=mix(kc,vec3(.10,.085,.065),rst*smoothstep(.35,1.0,w)*.65);
}else if(kind==3){
  float b=chip; kc*=mix(1.0,.74,smoothstep(.1,1.0,w)*(.35+.8*gr)); kr+=w*.20*(.4+gr); kr=mix(kr,.10+.1*dt.r,b*.6*(1.0-w*.4)); kc=mix(kc,kc*1.25+.02,b*.5); kr=mix(kr,.46,scr*.8); kc*=1.0-.26*scr; hgt-=hs*.05; float d=rst*smoothstep(.3,1.0,w); kc=mix(kc,vec3(.055,.045,.036),d*.72); kr=mix(kr,.8,d); km*=1.0-d*.7;
}else if(kind==4){
  kc=mix(kc,vec3(.16,.145,.125),w*.30*(.4+dt2.g)+chip*.18); kr=mix(kr,.95,w*.6); hgt-=scr*.05;
}else{
  kc*=mix(1.0,.52,w*(.5+gr)); kr+=.32*w*gr; kc=mix(kc,vec3(.10,.16,.12),rst*.45*w);
}
kc=mix(kc,vec3(.085,.070,.052),low*cav*w*.70*(.5+dt2.g*.7));
if(uHeat>0.0&&kz==6){ float ht=smoothstep(.72,.98,wt.a)*uHeat; totalEmissiveRadiance+=vec3(1.0,.16,.03)*ht*ht*1.8; }
totalEmissiveRadiance+=kc*em*mix(uEmisA,uEmisB,sB);
float edgeGlow=(smoothstep(wf-.020,wf-.002,wvp)-smoothstep(wf+.002,wf+.030,wvp))*step(.001,uWave)*step(uWave,.999); totalEmissiveRadiance+=uAccent*edgeGlow*2.2;
float detAmp=kind==2?.055:kind==1?.05:kind==4?.10:.018; hgt+=(dt.b-.5)*detAmp+(dt.r-.5)*detAmp*.5;
diffuseColor.rgb*=kc;
`;

export function createWeaponMaterial(): { material: MeshPhysicalMaterial; u: WeaponUniforms } {
  const kinds = () => ZONES.map((z) => WEAR_KIND[BASE_WEAR[z]] as number);
  const u: WeaponUniforms = {
    tAlbA: { value: null }, tOrmA: { value: null }, tNrmA: { value: null }, tAlbB: { value: null }, tOrmB: { value: null }, tNrmB: { value: null }, tWear: { value: null }, tId: { value: null }, tDetail: { value: null },
    uWear: { value: 0 }, uWave: { value: 0 }, uDissolve: { value: 0 }, uHeat: { value: 0 }, uKindA: { value: kinds() }, uKindB: { value: kinds() }, uBareA: { value: new Color(0.5, 0.49, 0.47) }, uBareB: { value: new Color(0.5, 0.49, 0.47) },
    uEmisA: { value: 0 }, uEmisB: { value: 0 }, uAccent: { value: new Color(1, 1, 1) }, uCoat: { value: new Vector3() }, uCoatB: { value: new Vector3() }, uHover: { value: 0 },
  };
  // clearcoat и iridescence включены всегда: сила задаётся uniform-ами, поэтому смена скина не требует новой программы
  const m = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 400 });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}`)
      .replace('#include <map_fragment>', MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(kr,.03,1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(km,0.0,1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        normal=normalize(normal+normalMatrix*kDel*faceDirection); vec3 coatN=normalize(mix(nonPerturbedNormal,normal,.55));
        normal=wpBump(-vViewPosition,normal,hgt*.001,faceDirection); nonPerturbedNormal=coatN; if(!(dot(normal,normal)<4.0)) normal=normalize(vViewPosition); // вырожденная грань не должна давать NaN`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
        material.clearcoat=saturate(coat*kCoat.x); material.clearcoatRoughness=clamp(kCoat.y+w*.35+geometryRoughness,.045,1.0); material.iridescence=saturate(irid*kIrid*coat);
        material.iridescenceThickness+=(dt2.b-.5)*40.0+(wt.a-.5)*60.0;`)
      .replace('#include <aomap_fragment>', /* glsl */ `
        float kAo=mix(1.0,kOrm.r,.92); reflectedLight.indirectDiffuse*=computeMultiBounceOcclusion(kAo,material.diffuseContribution);
        reflectedLight.indirectSpecular*=computeMultiBounceOcclusion(computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),kAo,material.roughness),material.specularColorBlended);
        reflectedLight.directSpecular*=mix(.35,1.0,kAo); reflectedLight.directDiffuse*=mix(.45,1.0,kAo); clearcoatSpecularIndirect*=kAo; clearcoatSpecularDirect*=mix(.35,1.0,kAo);`);
  };
  m.customProgramCacheKey = () => 'weapon-v1';
  return { material: m, u };
}

/** Записывает параметры скина в сторону A (текущий) или B (новый). */
export function applySkinSide(u: WeaponUniforms, m: MeshPhysicalMaterial, side: 'A' | 'B', set: SkinSet, skin: SkinDef) {
  u[`tAlb${side}`].value = set.albedo;
  u[`tOrm${side}`].value = set.orm;
  u[`tNrm${side}`].value = set.normal;
  u[`uKind${side}`].value = ZONES.map((z) => WEAR_KIND[skin.wear?.[z] ?? BASE_WEAR[z]]);
  (u[`uBare${side}`].value as Color).set(skin.bare ?? '#b3b0aa');
  u[`uEmis${side}`].value = skin.emissive ?? 0;
  const cc = skin.clearcoat ?? { amount: 0.75, rough: 0.16 };
  const ir = skin.iridescence;
  (side === 'A' ? u.uCoat : u.uCoatB).value.set(cc.amount, cc.rough, ir?.amount ?? 0);
  if (ir) {
    m.iridescenceIOR = ir.ior;
    m.iridescenceThicknessMinimum = ir.min;
    m.iridescenceThicknessMaximum = ir.max;
  }
}
