// Original lake fish models, shared by the garden and the standalone lake.
// Each scene owns its material and geometry cache.
window.createLakeFishModels = function (THREE, renderer) {
  const fishProfiles = {
    koi_kohaku: { name: 'Carpa Kohaku', size: [.29, .30, .92], colors: ['#ece6d8', '#fff9e9', '#cf3a18'], fin: 0xf9cdb0, tail: [.62, .31], style: 'koi', speed: 1.08 },
    koi_yamabuki: { name: 'Carpa Yamabuki', size: [.26, .28, .83], colors: ['#c59133', '#fff3b1', '#efbd43'], fin: 0xe9b44e, tail: [.56, .31], style: 'koi', speed: 1.19 },
    angelfish: { name: 'Acará-bandeira', size: [.115, .40, .60], colors: ['#949fac', '#f1ead5', '#272d31'], fin: 0xa8b5bd, tail: [.42, .24], style: 'angel', speed: .80 },
    neon_tetra: { name: 'Tetra-neon', size: [.088, .135, .43], colors: ['#284d66', '#d1d6bd', '#34eaff'], fin: 0xc5b9a5, tail: [.26, .135], style: 'tetra', speed: 1.8 },
    veil_betta: { name: 'Betta véu', size: [.145, .215, .53], colors: ['#082f42', '#4b9a9d', '#8254a7'], fin: 0x41c2c5, tail: [.85, .52], style: 'veil', speed: .73 },
    discus: { name: 'Acará-disco', size: [.14, .43, .58], colors: ['#b95e29', '#f9ba6f', '#33b4ab'], fin: 0x4ab2a2, tail: [.28, .18], style: 'disc', speed: .80 },
    glowing: { name: 'Carpa luminosa', size: [.28, .30, .90], colors: ['#93e6d5', '#fff4c3', '#ffb963'], fin: 0xa8ffdd, tail: [.65, .34], style: 'koi', speed: 1.45 }
  };

  const fishAssets = new Map();
  const eyeGeometry = new THREE.SphereGeometry(1, 12, 8);
  const pupilMaterial = new THREE.MeshBasicMaterial({ color: 0x081214 });
  const eyeShine = new THREE.MeshBasicMaterial({ color: 0xfff8db });
  const gillMaterial = new THREE.LineBasicMaterial({ color: 0x392e27, transparent: true, opacity: .46 });

  // Longitudinal sections from tail to snout. The compressed fish taper more abruptly at the tail.
  function fishSection(t, profile) {
    const broad = profile.style === 'disc' || profile.style === 'angel';
    const tailTaper = THREE.MathUtils.smoothstep(t, 0, .38);
    const headRound = Math.pow(Math.max(0, Math.cos(Math.PI * .5 * Math.max(0, t - .76) / .24)), .54);
    const taper = (.14 + .86 * Math.pow(tailTaper, broad ? .65 : .92)) * headRound;
    const head = Math.exp(-Math.pow((t - .77) / .29, 2));
    const waist = Math.max(.001, taper * (.40 + .40 * head + (broad ? .65 : .32) * Math.sin(Math.PI * t)));
    return [waist, waist * (1 + (broad ? .35 : .12) * Math.sin(Math.PI * t)), (t * 2 - 1) * profile.size[2]];
  }

  function fishSurface(t, around, profile, offset = 1) {
    const [w, h, z] = fishSection(t, profile);
    return new THREE.Vector3(
      Math.sin(around) * w * profile.size[0] * offset,
      Math.cos(around) * h * profile.size[1] * offset,
      z
    );
  }

  function fishSkin(profile, species) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(canvas.width, canvas.height);
    const displayColor = value => {
      const color = new THREE.Color(value);
      return THREE.SRGBColorSpace ? color.convertLinearToSRGB() : color;
    };
    const [back, belly, accent] = profile.colors.map(displayColor);
    const color = new THREE.Color();
    const stripeRed = displayColor(0xe24132);
    const { style } = profile;
    for (let y = 0; y < canvas.height; y++) {
      const around = y / canvas.height * Math.PI * 2;
      const top = Math.cos(around);
      const flank = Math.sin(around);
      for (let x = 0; x < canvas.width; x++) {
        const t = x / canvas.width;
        color.copy(back).lerp(belly, .50 - .45 * top);
        let marking = 0;
        if (species === 'koi_kohaku') {
          const wobble = .075 * Math.sin(t * 62 + around * 4) + .045 * Math.sin(t * 105 - around * 7);
          const islands = Math.max(
            1 - Math.pow((t - .78) / .125, 2) - Math.pow((flank + .24) / .80, 2),
            1 - Math.pow((t - .50) / .105, 2) - Math.pow((flank - .44) / .91, 2),
            1 - Math.pow((t - .25) / .087, 2) - Math.pow((flank + .38) / .79, 2)
          );
          marking = THREE.MathUtils.smoothstep(islands + wobble + Math.min(0, top) * 2.8, -.03, .11);
        } else if (style === 'angel') {
          const stripe = Math.cos(t * 30 + top * .64 + Math.sin(t * 10) * .28);
          marking = THREE.MathUtils.smoothstep(stripe, .48, .81) * THREE.MathUtils.smoothstep(t, .10, .21);
        } else if (style === 'tetra') {
          marking = Math.exp(-Math.pow((top - .16 - t * .17) * 8, 2)) * THREE.MathUtils.smoothstep(t, .14, .31);
          color.lerp(stripeRed, THREE.MathUtils.smoothstep(-top, .18, .55) * (1 - THREE.MathUtils.smoothstep(t, .57, .70)));
        } else if (style === 'disc') {
          marking = THREE.MathUtils.smoothstep(Math.sin(top * 23 + t * 14 + Math.sin(t * 17) * 1.7), .32, .77) * .83;
        } else if (style === 'veil') {
          marking = .48 + .35 * Math.sin(t * 25 + around * 2);
        } else {
          marking = .42 + .26 * top;
        }
        const rows = y / 5.8;
        const cells = x / 11 + Math.floor(rows) * .5;
        const edge = Math.abs((cells % 1) - .5);
        const scale = Math.exp(-Math.pow(((rows % 1) - .18 - edge * edge * 1.8) * 8, 2));
        const grain = THREE.MathUtils.smoothstep(t, .08, .23) * (1 - THREE.MathUtils.smoothstep(t, .73, .87));
        color.lerp(accent, marking).multiplyScalar(.91 + grain * (scale * .20 + .055 * Math.sin(cells * 6.28)));
        const i = (y * canvas.width + x) * 4;
        pixels.data[i] = color.r * 255;
        pixels.data[i + 1] = color.g * 255;
        pixels.data[i + 2] = color.b * 255;
        pixels.data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    else texture.encoding = THREE.sRGBEncoding;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function fishBody(profile) {
    const positions = [], uv = [], indices = [];
    const rings = 36, sides = 24;
    for (let i = 0; i <= rings; i++) {
      for (let j = 0; j <= sides; j++) {
        const t = i / rings, s = j / sides;
        positions.push(...fishSurface(t, s * Math.PI * 2, profile).toArray());
        uv.push(t, 1 - s);
        if (i < rings && j < sides) {
          const a = i * (sides + 1) + j;
          const b = a + sides + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const normal = geometry.attributes.normal;
    for (let i = 0; i <= rings; i++) {
      const a = i * (sides + 1), b = a + sides;
      const joined = new THREE.Vector3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
      normal.setXYZ(a, joined.x, joined.y, joined.z);
      normal.setXYZ(b, joined.x, joined.y, joined.z);
    }
    return geometry;
  }

  // A curved membrane with radial ridges and tonal variation along the fin rays.
  function finGeometry(anchor, outline, billow, color, rayCount = 9) {
    const curve = new THREE.CatmullRomCurve3(outline.map(point => new THREE.Vector3(...point)));
    const positions = [], colors = [], indices = [];
    const across = rayCount * 4, along = 8;
    const point = new THREE.Vector3();
    const tint = new THREE.Color();
    for (let i = 0; i <= across; i++) {
      const u = i / across;
      const edge = curve.getPoint(u);
      for (let j = 0; j <= along; j++) {
        const t = .005 + .995 * j / along;
        const ridge = .5 + .5 * Math.cos(u * rayCount * Math.PI * 2);
        point.copy(anchor).lerp(edge, t);
        point.x += billow * Math.sin(t * Math.PI * .86) * (Math.sin(u * 10) + ridge * .27) * Math.sin(u * Math.PI);
        positions.push(point.x, point.y, point.z);
        tint.copy(color).multiplyScalar(.57 + .29 * ridge + .39 * Math.sin(t * 2.65));
        colors.push(tint.r, tint.g, tint.b);
        if (i < across && j < along) {
          const a = i * (along + 1) + j, b = a + along + 1;
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  function getFishAssets(species, profile, luminous) {
    if (fishAssets.has(species)) return fishAssets.get(species);
    const [length, height] = profile.tail;
    const finColor = new THREE.Color(profile.fin);
    if (!THREE.SRGBColorSpace) finColor.convertSRGBToLinear();
    const veil = profile.style === 'veil', angel = profile.style === 'angel', disc = profile.style === 'disc';
    const zero = new THREE.Vector3();
    const tailOutline = veil
      ? [[0,.07,0],[.05,height*.66,-length*.70],[.02,height*.38,-length*.93],[-.02,0,-length],[.06,-height*.48,-length*.91],[.08,-height,-length*.62],[0,-.07,0]]
      : [[0,.065,0],[0,height*.60,-length*.64],[0,height,-length],[0,0,-length*(disc ? .91 : .63)],[0,-height*.92,-length*.91],[0,-.065,0]];
    const y = profile.size[1], z = profile.size[2];
    const dorsalHeight = angel ? .85 : disc ? .49 : veil ? .43 : y * 1.32;
    const dorsal = [[0,y*.88,z*.40],[0,dorsalHeight,z*.13],[0,dorsalHeight*.88,-z*.24],[0,y*.58,-z*.64]];
    const anal = [[0,-y*.77,z*.18],[0,angel ? -.75 : -dorsalHeight*.90,-z*.20],[0,angel ? -.87 : -dorsalHeight*.98,-z*.72],[0,-y*.33,-z*.80]];
    const pectoral = side => finGeometry(zero, [[0,0,0],[side*y*.79,.008,-z*.12],[side*y*1.18,-.035,-z*.36],[side*y*.56,-.075,-z*.46],[0,-.012,-z*.12]], side*.025, finColor, 7);
    const asset = {
      body: fishBody(profile),
      material: new THREE.MeshPhysicalMaterial({
        map: fishSkin(profile, species), roughness: .34, metalness: .16, clearcoat: .57,
        clearcoatRoughness: .32, emissive: luminous ? 0x4dbfa4 : 0, emissiveIntensity: .85
      }),
      finMaterial: new THREE.MeshStandardMaterial({
        vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .83,
        depthWrite: false, roughness: .44, emissive: luminous ? 0x64b9aa : 0, emissiveIntensity: .65
      }),
      iris: new THREE.MeshStandardMaterial({ color: angel || disc ? 0xd6813d : 0xa67537, roughness: .32 }),
      tail: finGeometry(zero, tailOutline, veil ? .21 : .062, finColor, veil ? 15 : 10),
      dorsal: finGeometry(new THREE.Vector3(0,y*.79,z*.12), dorsal, veil ? .10 : .041, finColor),
      anal: finGeometry(new THREE.Vector3(0,-y*.70,-z*.12), anal, veil ? .11 : .045, finColor),
      left: pectoral(1), right: pectoral(-1)
    };
    fishAssets.set(species, asset);
    return asset;
  }

  function buildFishMesh(species) {
    const profile = fishProfiles[species];
    const isGlowing = species === 'glowing';
    const asset = getFishAssets(species, profile, isGlowing);
    const root = new THREE.Group();
    root.name = profile.name;
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    bodyGroup.add(new THREE.Mesh(asset.body, asset.material));

    function addFin(geometry, parent) {
      const mesh = new THREE.Mesh(geometry, asset.finMaterial);
      mesh.renderOrder = 1;
      parent.add(mesh);
      return mesh;
    }

    addFin(asset.dorsal, bodyGroup);
    addFin(asset.anal, bodyGroup);
    const tailPivot = new THREE.Group();
    tailPivot.position.z = -profile.size[2] * .94;
    bodyGroup.add(tailPivot);
    addFin(asset.tail, tailPivot);
    const leftFin = addFin(asset.left, bodyGroup);
    const rightFin = addFin(asset.right, bodyGroup);
    for (const side of [-1, 1]) {
      const fin = side > 0 ? leftFin : rightFin;
      fin.position.copy(fishSurface(.58, side * 1.91, profile, .91));
      const pupilSize = Math.min(.065, .028 + profile.size[0] * .115);
      const socket = fishSurface(.83, side * 1.08, profile, 1.0);
      const eye = new THREE.Group();
      eye.position.copy(socket);
      eye.rotation.y = side * 1.11;
      bodyGroup.add(eye);
      for (const [mat, ratio, depth] of [[asset.iris, 1, 0], [pupilMaterial, .70, .018], [eyeShine, .20, .036]]) {
        const orb = new THREE.Mesh(eyeGeometry, mat);
        orb.scale.set(pupilSize*ratio, pupilSize*ratio, pupilSize*ratio*.53);
        orb.position.set(mat === eyeShine ? -.013 : 0, mat === eyeShine ? .015 : 0, depth);
        eye.add(orb);
      }
      const gill = Array.from({ length: 12 }, (_, i) => {
        const v = i / 11;
        return fishSurface(.72 - Math.sin(v * Math.PI) * .048, side * (.68 + v * 1.68), profile, 1.018);
      });
      addFishLine(gill);
      if (profile.style === 'angel' || profile.style === 'koi') {
        const barbel = profile.style === 'koi';
        const base = fishSurface(barbel ? .94 : .59, side * 2.32, profile);
        addFishLine([base, base.clone().add(new THREE.Vector3(side*.055, -.06, -.045)),
          base.clone().add(new THREE.Vector3(side*.085, barbel ? -.085 : -.55, barbel ? -.09 : -.28))]);
      }
    }
    addFishLine(Array.from({ length: 11 }, (_, i) => fishSurface(.982 - Math.sin(i / 10 * Math.PI)*.018, 1.86 + i / 10 * 2.56, profile, 1.04)));

    function addFishLine(points) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gillMaterial);
      line.renderOrder = 1;
      bodyGroup.add(line);
    }

    if (isGlowing) {
      const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(.95, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
      root.add(hitSphere);
      const marker = new THREE.Mesh(new THREE.RingGeometry(.55, .58, 48).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({ color: 0xacf7d7, transparent: true, opacity: .58, depthWrite: false, side: THREE.DoubleSide }));
      marker.position.y = .34;
      marker.renderOrder = 4;
      root.add(marker);
      root.userData.aura = marker;
    }
    return { root, bodyGroup, tailPivot, leftFin, rightFin, isGlowing };
  }
  return { fishProfiles, buildFishMesh };
};
