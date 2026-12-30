// Physical units are millimetres. The finger rig and the glass plane share
// one coordinate system with height along Y and the keyboard toward -Z.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// A single label atlas keeps the whole keyboard at two draw calls.
function keyboard(add) {
  const caps = [],
    tops = []
  const atlas = document.createElement('canvas')
  atlas.width = 2048
  atlas.height = 1024
  const c = atlas.getContext('2d')
  c.fillStyle = '#14191b'
  c.fillRect(0, 0, atlas.width, atlas.height)
  function keycap(x, z, width, text = '') {
    const left = Math.round((x - width / 2 + 151) * 6.7)
    const top = Math.round((-z - 55) * 7)
    const w = Math.floor(width * 6.7)
    c.save()
    c.translate(left, top)
    const shade = c.createLinearGradient(0, 0, 8, 100)
    shade.addColorStop(0, '#20282a')
    shade.addColorStop(1, '#13191c')
    c.fillStyle = shade
    c.fillRect(0, 0, w, 100)
    c.fillStyle = '#d7d9d4'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (text[0] === '!') {
      c.font = '400 30px system-ui'
      c.fillText(text[1], text[2] === 'L' ? w - 30 : 30, 24)
      c.font = '500 17px DM, sans-serif'
      c.fillText(text[1] === '⌥' ? 'option' : 'command', w / 2, 76)
    } else if (text === 'control' || text === 'shift') {
      c.font = '500 17px DM, sans-serif'
      c.fillText(text, w / 2, 76)
    } else {
      c.font = '450 32px DM, sans-serif'
      c.fillText(text, w / 2, 50)
    }
    c.restore()
    const cap = new RoundedBoxGeometry(width, 2.65, 16.32, 3, 1.2)
    cap.translate(x, 1, z)
    caps.push(cap)
    const face = new T.PlaneGeometry(width - 2.25, 14.05)
    const uv = face.attributes.uv
    for (let j = 0; j < uv.count; j++)
      uv.setXY(
        j,
        (left + 1 + uv.getX(j) * (w - 2)) / atlas.width,
        1 - (top + 1 + (1 - uv.getY(j)) * 98) / atlas.height,
      )
    face.rotateX(-Math.PI / 2)
    face.translate(x, 2.34, z)
    tops.push(face)
  }
  keycap(-6, -62.2, 92.6)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'L' : 'R'
    keycap(-6 + sign * 59, -62.2, 21, '!⌘' + side)
    keycap(-6 + sign * 80.4, -62.2, 17.2, '!⌥' + side)
    for (let j = 0; j < 3; j++)
      keycap(
        -6 + sign * (100 + 19 * j),
        -62.2,
        16.3,
        (sign === 1 ? ['←', '↕', '→'] : ['control', 'fn', ''])[j],
      )
  }
  for (const [row, letters, offset] of [
    [0, 'ZXCVBNM,./', -83],
    [1, 'ASDFGHJKL;', -92.5],
    [2, 'QWERTYUIOP', -99],
    [3, '1234567890', -102],
  ]) {
    for (let j = -3; j < letters.length + 4; j++) {
      const x = offset + j * 19
      if (row === 0 && j === -1) keycap(-116, -81.2, 44, 'shift')
      else if (row === 0 && j === letters.length) keycap(125, -81.2, 28, 'shift')
      else if (Math.abs(x) < 142 && (row !== 0 || (j >= 0 && j < letters.length)))
        keycap(x, -81.2 - 19 * row, 16.6, letters[j])
    }
  }
  const map = new T.CanvasTexture(atlas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  add(
    mergeGeometries(caps),
    new T.MeshStandardMaterial({ color: 0x131a1b, roughness: 0.7, metalness: 0.0 }),
  )
  add(mergeGeometries(tops), new T.MeshBasicMaterial({ map }))
  for (const part of caps.concat(tops)) part.dispose()
}

const finish = `
  varying vec2 p;
  uniform vec3 joints[34];
  uniform bool duet;
  uniform vec4 contact[4]; // centre x,z, pressure and age
  uniform vec4 lift;
  float box(vec2 p, vec2 halfSize,float r){
    vec2 d=abs(p)-halfSize+vec2(r);
    return min(max(d.x,d.y),0.)+length(max(d,0.))-r;
  }
  float g(float d,float s){return exp(-d*d/(s*s));}
  float grain(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z)-.5;}
  void main(){
    float d=box(p,vec2(71.5,44.2),3.6);
    float pad=1.-smoothstep(-.2,.05,d);
    float t=clamp(1.-length(p-vec2(-66.,-53.))/245.,0.,1.);
    vec3 metal=mix(vec3(.39,.44,.46),vec3(.295,.349,.362),pad)*(.61+.48*t);
    metal+=vec3(.145,.112,.072)*g(p.x+p.y*.54+69.,51.);
    metal+=vec3(.013,.068,.068)*g(p.x+p.y*.43-86.,64.);
    vec3 color=metal+grain(floor(p*7.))*(.062-.026*pad);
    // Recessed glass with a fine chamfer catching key and fill.
    color=mix(color,vec3(.014,.031,.041),.96*g(d,.38));
    color+=vec3(.49,.49,.43)*g(d-.52,.16)*(.72+.25*sin(.055*p.x));
    color+=vec3(.17,.21,.19)*g(d+.48,.15);
    color*=1.-.55*g(p.y+52.56,.44)-.14*g(p.y+52.09,.31);
    color+=.19*g(p.y+52.15,.21);
    float slot=box(p-vec2(0.,53.6),vec2(43.,5.3),4.8);
    color=mix(color,color*.55+.2*g(p.y-49.,.75),1.-smoothstep(-.2,.1,slot));
    color+=.12*g(slot,.2);
    // Joint occlusion broadens as the hand lifts. A second, tighter lobe
    // at each fingertip anchors the contact edge to the trackpad.
    float shade=0.;
    for(int j=0;j<34;j++){
      if(j==17&&!duet)break;
      int i=j%17;
      vec3 joint=joints[j];
      float radius=(i==0||i==4||i==8||i==11||i==13)?7.2:(i==16?29.:10.);
      float h=max(0.,joint.y-radius);
      float reach=radius+.51*h;
      vec2 diff=p-joint.xz-vec2(.32,.25)*h;
      shade+=.84*exp(-dot(diff,diff)/(reach*reach))*radius/(radius+1.52*h);
    }
    color*=.24+.76*exp(-shade*1.47);
    for(int i=0;i<4;i++){
      if(i==2&&!duet)break;
      vec4 a=contact[i];
      vec2 q=p-a.xy;
      float r=length(q);
      color*=1.-.58*g(r,7.)*exp(-lift[i]*.19);
      if(a.w<0.||pad<.001)continue;
      vec3 hue=i==0?vec3(.26,1.,.863):vec3(1.,.622,.184);
      if(duet&&i==1)hue=vec3(.36,.67,1.);
      float force=clamp(a.z,0.,1.);
      float radius=10.4+4.45*force;
      float flash=exp(-a.w*7.);
      float wave=g(r-10.-a.w*46.,.32+.45*a.w)*exp(-a.w*3.7);
      float ring=g(r-radius,.28)+.68*g(r-radius+2.,.19);
      float core=g(r,10.)*(.87+.58*force);
      float glow=g(r,21.)*(.14+.19*force+.24*flash)+.3*g(r-radius,1.8);
      color+=pad*(hue*(glow+core+.76*wave+.83*ring)+vec3(.56,.55,.49)*(ring*.82+.53*core));
    }
    gl_FragColor=vec4(color,1.);
  }
`

export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  })
  const camera = new T.PerspectiveCamera(20, 1, 50, 1800)
  const scene = new T.Scene()
  scene.background = new T.Color('#071012')
  const rig = new T.Group()
  scene.add(rig)
  const hemi = new T.HemisphereLight(0xd8ece7, 0x709483, 1.5)
  const key = new T.DirectionalLight(0xffecd3, 2.45)
  key.position.set(-6, 12, -6)
  const fill = new T.DirectionalLight(0x94ffef, 1.14)
  fill.position.set(6, 2, -4)
  rig.add(hemi, key, fill)
  function add(geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    rig.add(mesh)
    return mesh
  }
  add(
    new RoundedBoxGeometry(292, 1.5, 116, 3, 1),
    new T.MeshStandardMaterial({ color: 0x010303, roughness: 1.0 }),
    0,
    -0.34,
    -110.4,
  )
  keyboard(add)
  add(
    new RoundedBoxGeometry(338, 7, 266, 4, 3.3),
    new T.MeshStandardMaterial({ color: 0x3c494c, roughness: 0.36, metalness: 0.57 }),
    0,
    -3.75,
    -80,
  )
  const joints = Array.from({ length: 34 }, () => new T.Vector3(0, 750, 0))
  const contact = Array.from({ length: 4 }, () => new T.Vector4())
  const lift = new T.Vector4()
  const duet = { value: false }
  const metal = new T.ShaderMaterial({
    uniforms: {
      duet,
      joints: { value: joints },
      contact: { value: contact },
      lift: { value: lift },
    },
    vertexShader: `varying vec2 p;void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      p=w.xz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
    fragmentShader: finish,
  })
  add(new T.PlaneGeometry(331, 260), metal, 0, 0, -78).rotation.x = -Math.PI / 2
  add(
    new T.PlaneGeometry(1800, 1800),
    new T.MeshStandardMaterial({ color: 0x091313 }),
    0,
    -8,
    0,
  ).rotation.x = -Math.PI / 2
  let width = 0,
    height = 0
  function render({ time, locations, fingers }) {
    const w = canvas.clientWidth || 900,
      h = canvas.clientHeight || 610
    if (w !== width || h !== height) {
      width = w
      height = h
      const ratio = Math.min(1.65, Math.max(1.24, window.devicePixelRatio), Math.sqrt(1480000 / (w * h)))
      renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
      camera.aspect = w / h
      camera.far = Math.max(1800, 683 / camera.aspect + 500)
      camera.updateProjectionMatrix()
    }
    duet.value = fingers.length === 4
    for (let j = 0; j < locations.length; j++) joints[j].copy(locations[j])
    for (let j = 0; j < fingers.length; j++) {
      const finger = fingers[j]
      contact[j].set(finger.x, finger.z, finger.pressure, finger.age)
      lift.setComponent(j, finger.height)
    }
    const phase = time * 0.455
    const yaw = duet.value ? 0.11 * Math.sin(phase * 0.66) : -0.365 + 0.058 * Math.sin(phase - 0.44)
    const elev = (duet.value ? 1.24 : 1.1) + 0.036 * Math.sin(phase + 0.78)
    const distance = Math.max(452, (duet.value ? 683 : 641) / camera.aspect) + 5 * Math.cos(phase)
    const focus = duet.value ? 1 : -5
    camera.position.set(
      2 + distance * Math.sin(yaw) * Math.cos(elev),
      distance * Math.sin(elev),
      focus + distance * Math.cos(yaw) * Math.cos(elev),
    )
    camera.lookAt(2, 0, focus)
    renderer.render(scene, camera)
  }
  function dispose() {
    scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose()
        obj.material.map?.dispose()
        obj.material.dispose()
      }
    })
    scene.clear()
    renderer.dispose()
  }
  return { scene, render, dispose }
}
