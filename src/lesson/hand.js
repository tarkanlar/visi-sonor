import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import rig from './right.glb?url&inline'
const V = (...args) => new T.Vector3(...args)
const turn = (ax, deg) => new T.Quaternion().setFromAxisAngle(ax, (deg * Math.PI) / 180)
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1)

// Smooth the rigged model after articulation. Weld the UV splits first,
// so all the individual fingertips share a continuous normal at their seams.
function smoothMesh(src) {
  const geo = src.geometry,
    id = new Map(),
    remap = [],
    original = []
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const v = V().fromBufferAttribute(geo.attributes.position, i)
    const key = v
      .toArray()
      .map((x) => x.toFixed(6))
      .join(':')
    if (!id.has(key)) {
      id.set(key, original.length)
      original.push(i)
    }
    remap.push(id.get(key))
  }
  const idx = Array.from(geo.index.array, (i) => remap[i]),
    out = new T.BufferGeometry()
  const edges = new Map(),
    adj = original.map(() => new Set()),
    tris = []
  const edge = (a, b, c) => {
    const key = a < b ? a * 4096 + b : b * 4096 + a
    if (!edges.has(key)) edges.set(key, { id: original.length + edges.size, a, b, c, d: c })
    else edges.get(key).d = c
    adj[a].add(b)
    adj[b].add(a)
    return edges.get(key).id
  }
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = idx.slice(i, i + 3)
    const m = edge(a, b, c),
      n = edge(b, c, a),
      p = edge(c, a, b)
    tris.push(a, m, p, b, n, m, c, p, n, m, n, p)
  }
  const pts = original.map(() => V()),
    dest = Array.from({ length: original.length + edges.size }, () => V())
  const pos = new T.Float32BufferAttribute(new Float32Array(3 * dest.length), 3)
  out.setAttribute('position', pos)
  out.setIndex(tris)
  function update() {
    original.forEach((j, i) => src.getVertexPosition(j, pts[i]))
    for (const { a, b, c, d, id } of edges.values())
      dest[id]
        .copy(pts[a])
        .add(pts[b])
        .multiplyScalar(0.375)
        .addScaledVector(pts[c], 0.125)
        .addScaledVector(pts[d], 0.125)
    adj.forEach((ns, i) => {
      const r = dest[i].copy(pts[i]).multiplyScalar(0.625)
      for (const n of ns) r.addScaledVector(pts[n], 0.375 / ns.size)
    })
    dest.forEach(({ x, y, z }, i) => pos.setXYZ(i, z * 1000, x * 1000, y * 1000))
    pos.needsUpdate = true
    out.computeVertexNormals()
  }
  return { out, dest, update }
}

export async function buildHand(scene, left = false) {
  const bytes = Uint8Array.from(atob(rig.split(',')[1]), (c) => c.charCodeAt(0))
  const model = await new GLTFLoader().parseAsync(bytes.buffer, '')
  let skin
  model.scene.traverse((node) => {
    if (node.isSkinnedMesh) skin = node
  })
  skin.skeleton.pose()
  model.scene.updateMatrixWorld(true)
  const bones = skin.skeleton.bones
  const base = bones.map((j) => ({ p: j.position.clone(), q: j.quaternion.clone() }))
  const { out, dest, update } = smoothMesh(skin)
  const hit = { value: V() },
    bass = { value: V() },
    strength = { value: new T.Vector2() }
  const duet = { value: false }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { hit, bass, strength, leftHand: { value: left }, duet },
    vertexShader: `varying vec3 norm,pos,w;
      void main(){norm=normalize(normalMatrix*normal); w=(modelMatrix*vec4(position,1.)).xyz;
        pos=(modelViewMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(pos,1.);}`,
    fragmentShader: `varying vec3 norm,pos,w;
      uniform bool leftHand,duet;
      uniform vec3 hit;
      uniform vec3 bass; uniform vec2 strength;
      float sat(float x){return clamp(x,0.,1.);}
      void main(){
        vec3 n=normalize(norm),v=normalize(-pos);
        float rim=pow(1.-sat(dot(v,n)),1.75);
        float key=sat(dot(n, normalize(vec3(-.48,.83,.37))));
        float fill=sat(dot(n,normalize(vec3(1.,-.2,.3))));
        float bounced=sat(dot(n,normalize(vec3(-.2,-1.,-.4))));
        float soft=pow(sat(dot(n,normalize(vec3(-.55,.75,.45)+v))),20.);
        float edge=pow(sat(dot(n,normalize(vec3(.42,.3,-.6)+v))),11.);
        float d=distance(hit,w),db=distance(bass,w);
        // In the near-overhead duet view, carry the contact glow up the
        // finger so a curled knuckle never hides a held note at either edge.
        if(duet){
          vec2 glass=w.xz+w.y*(w.xz-cameraPosition.xz)/(cameraPosition.y-w.y);
          d=length(hit.xz-glass);
          db=length(bass.xz-glass);
        }
        vec3 color=vec3(.025,.074,.095)+key*vec3(.12,.31,.317)+fill*vec3(.045,.097,.127);
        color+=soft*vec3(.18,.23,.21)+edge*vec3(.16,.29,.28)+bounced*vec3(.02,.14,.16);
        color+=rim*vec3(.45,.73,.67);
        float bands=sin(w.y*3.0+w.x*.09+w.z*.11);
        color+=vec3(.037,.098,.082)*smoothstep(.9,1.,bands)*(.54+rim);
        color*=.80+.2*smoothstep(0.,25.,w.y);
        vec3 indexHue=leftHand?vec3(1.,.56,.13):vec3(.12,1.,.88);
        vec3 thumbHue=duet?vec3(.34,.66,1.):vec3(1.,.56,.13);
        color=mix(color,indexHue+rim*.36+key*.18, strength[0]*exp(-d*d/300.));
        color+=(leftHand?vec3(1.,.72,.39):vec3(.66,1.,.95))*strength[0]*exp(-d*d/105.);
        color=mix(color,thumbHue+rim*.28+key*.18, strength[1]*exp(-db*db/310.));
        color+=(duet?vec3(.62,.83,1.):vec3(1.,.72,.39))*strength[1]*exp(-db*db/105.);
        float near=max(strength.x*exp(-d*d/760.),strength.y*exp(-db*db/760.));
        color=mix(color*.80,vec3(.46,.96,.86),rim*.47)+vec3(.02,.065,.04);
        color+=vec3(.035,.071,.096)*soft;
        float alpha=clamp(.60+rim*.45+.19*key-.40*near,.29,1.);
        gl_FragColor=vec4(color,alpha);
      }`,
  })
  const hand = new T.Mesh(out, material)
  hand.frustumCulled = false
  const depth = new T.Mesh(
    out,
    new T.ShaderMaterial({
      colorWrite: false,
      vertexShader: material.vertexShader,
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 2,
    }),
  )
  depth.frustumCulled = false
  depth.renderOrder = 9
  hand.add(depth)
  // The left rig solves in the same local frame as the right one. Reflect
  // the entire rig, including its depth pass, back onto the physical pad.
  const mount = new T.Group()
  mount.scale.x = left ? -1 : 1
  mount.add(hand)
  scene.add(mount)
  const move = (start, end, angles, spread = 0, roll = 0) => {
    const q = turn(X, spread).multiply(turn(Y, roll))
    for (let j = start; j <= end; j++) {
      if (j !== start)
        bones[j].position
          .copy(base[j].p)
          .sub(base[j - 1].p)
          .applyQuaternion(q)
          .add(bones[j - 1].position)
      q.multiply(turn(Z, -(angles[j - start] || 0)))
      bones[j].quaternion.copy(q).multiply(base[j].q)
    }
  }
  const toPad = (p) => V(p.z, p.x, p.y).multiplyScalar(1000)
  const toLocal = (p) => V(p.y, p.z, p.x).multiplyScalar(0.001)
  const world = (p) => toPad(p).applyQuaternion(hand.quaternion).add(hand.position)
  const at = (i) => world(bones[i].position)
  const dir = (a, b) => base[b].p.clone().sub(base[a].p)
  const shaft = dir(1, 2)
  const arc = turn(Z, -8)
  const thumb = dir(2, 3).add(dir(3, 4).applyQuaternion(arc))
  const lengthA = shaft.length(),
    lengthB = thumb.length()
  const inLocal = (p) => toLocal(p.clone().applyQuaternion(hand.quaternion.clone().invert()))
  // Solve the two thumb links on the plane through the target and thenar
  // joint. The thumb's outer knuckle bows out of the palm toward the light.
  function aimThumb(target) {
    const root = at(1)
    const aim = target.clone().sub(root)
    const normal = V(-1, 0.57, 0.06)
    aim.normalize()
    normal.addScaledVector(aim, -normal.dot(aim)).normalize()
    const length = Math.min(lengthA + lengthB - 0.0001, root.distanceTo(target) * 0.001)
    const along = (length ** 2 + lengthA ** 2 - lengthB ** 2) / (2 * length)
    const away = Math.sqrt(Math.max(0, lengthA ** 2 - along ** 2))
    const upper = inLocal(
      aim.clone().multiplyScalar(along).addScaledVector(normal, away),
    ).normalize()
    const lower = inLocal(
      aim
        .clone()
        .multiplyScalar(length - along)
        .addScaledVector(normal, -away),
    ).normalize()
    const q1 = new T.Quaternion().setFromUnitVectors(shaft.clone().normalize(), upper)
    const q2 = new T.Quaternion().setFromUnitVectors(thumb.clone().normalize(), lower)
    const q3 = q2.clone().multiply(arc)
    for (const [i, q] of [
      [1, q1],
      [2, q2],
      [3, q3],
      [4, q3],
    ]) {
      bones[i].quaternion.copy(q).multiply(base[i].q)
      if (i < 4)
        bones[i + 1].position
          .copy(dir(i, i + 1))
          .applyQuaternion(q)
          .add(bones[i].position)
    }
  }
  model.scene.updateMatrixWorld(true)
  update()
  const tipVertices = (i) =>
    dest.filter(
      (p) => p.distanceTo(bones[i].position) < 0.015 || p.distanceTo(bones[i - 1].position) < 0.011,
    )
  const pointer = tipVertices(9),
    bassPad = tipVertices(4)
  function padPoint(face) {
    const pts = face.map(world)
    const low = Math.min(...pts.map((v) => v.y))
    let c = V(),
      sum = 0
    for (const p of pts) {
      const w = Math.exp(-(p.y - low) / 1.35)
      c.addScaledVector(p, w)
      sum += w
    }
    c.multiplyScalar(1 / sum)
    c.y = low
    return c
  }
  const goal = (p) => V(mount.scale.x * p.x, p.age < 0 ? p.height : -0.18 * p.pressure, p.z)
  return (pose) => {
    duet.value = pose.fingers.length === 4
    mount.visible = !left || duet.value
    if (!mount.visible) return null
    const t = pose.time + (left ? 1.35 : 0)
    const [first, second] = left ? pose.fingers.slice(2) : pose.fingers
    const A = goal(first),
      B = goal(second)
    const dx = A.x - B.x,
      dz = B.z - A.z
    const breath = Math.sin(2.34 * t)
    const roll = Math.sin(1.18 * t)
    hand.position.set(0, 0, 0)
    const lift = Math.min(first.height / 20, 1)
    const arch = (first.pressure - 0.55) * 4 - lift * 10
    // The wrist follows the span rather than stretching a finger.
    function configure(yaw, flex) {
      hand.quaternion
        .copy(turn(Y, yaw))
        .multiply(turn(X, 14 + roll * 1.6))
        .multiply(turn(Z, 9 + breath))
      move(6, 9, [32 + arch + flex * 0.32, 51 + flex - arch * 0.5, 16 + arch * 0.22], 1.4 + roll)
      move(11, 14, [14 + breath * 3, 46 + roll * 2, 23 + breath * 2], 3.5)
      move(16, 19, [14 + roll * 2, 51 + breath * 3, 26 + roll * 2], 5)
      move(21, 24, [16 + breath, 52 + roll * 3, 27 + breath * 2], 6)
      hand.position.set(0, 0, 0)
      hand.position
        .copy(A)
        .add(V(0, 6.8, 0))
        .sub(toPad(bones[9].position).applyQuaternion(hand.quaternion))
    }
    let yaw = 4 + (45 - dx) * 0.36 + (dz - 37) * 0.28
    let flex = 0
    // Leave a little extra room for the raised left thumb to curl.
    const reach = left ? 71.2 : 74.6
    const target = B.clone().add(V(0, 7.6, 0))
    for (let k = 0; k < 5; k++) {
      configure(yaw, flex)
      const error = at(1).distanceTo(target) - reach
      yaw -= 0.44 * error
      flex += 0.77 * error
    }
    configure(yaw, flex)
    // Refine against the skinned, subdivided fingertip pads. The tracked
    // skeletal endpoints sit inside the hand, above the actual glass.
    const passes = duet.value ? 4 : 3
    for (let i = 0; i < passes; i++) {
      aimThumb(target)
      model.scene.updateMatrixWorld(true)
      update()
      hand.position.add(A.clone().sub(padPoint(pointer)))
      if (i + 1 < passes) target.add(B.clone().sub(padPoint(bassPad)))
    }
    const actual = [padPoint(pointer), padPoint(bassPad)]
    const error = actual.map((v, i) => v.distanceTo(i === 0 ? A : B))
    const locations = [9, 8, 7, 6, 14, 13, 12, 11, 18, 17, 16, 23, 22, 4, 3, 2, 0].map(at)
    if (left) {
      for (const p of locations) p.x *= -1
      for (const p of actual) p.x *= -1
    }
    hit.value.set(first.x, 0, first.z)
    bass.value.set(second.x, 0, second.z)
    strength.value.set(...[first, second].map((p) => (p.age < 0 ? 0 : 0.32 + p.pressure * 0.68)))
    return {
      ...pose,
      locations,
      actual,
      error,
      yaw,
      flex,
      min: Math.min(...dest.map((p) => world(p).y)),
    }
  }
}
