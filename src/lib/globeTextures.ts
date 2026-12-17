import * as THREE from 'three';

// Simplified natural landmass outlines [lng, lat] for procedural equirectangular canvas projection
const LANDMASS_POLYGONS: Array<Array<[number, number]>> = [
  // North America + Central America
  [
    [-168, 66], [-162, 70], [-140, 70], [-125, 71], [-110, 74], [-95, 74], [-80, 70],
    [-64, 62], [-55, 52], [-60, 46], [-67, 45], [-70, 41], [-76, 35], [-81, 31],
    [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-90, 21], [-87, 21],
    [-88, 16], [-83, 15], [-83, 10], [-78, 8], [-80, 7], [-85, 10], [-92, 14],
    [-105, 19], [-110, 24], [-114, 31], [-117, 32], [-122, 37], [-124, 43], [-125, 49],
    [-135, 57], [-150, 60], [-162, 55], [-166, 60], [-168, 66],
  ],
  // Greenland
  [
    [-55, 60], [-43, 60], [-33, 68], [-20, 76], [-24, 82], [-50, 83], [-70, 77],
    [-60, 70], [-55, 60],
  ],
  // Cuba & Hispaniola (Caribbean)
  [[-84, 22], [-75, 20], [-74, 21], [-82, 23], [-84, 22]],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-52, 4], [-50, 0], [-35, -6], [-38, -13],
    [-40, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -43], [-68, -52], [-67, -55],
    [-73, -54], [-75, -46], [-72, -36], [-70, -20], [-77, -12], [-81, -5], [-79, 2],
    [-78, 9],
  ],
  // UK & Ireland
  [[-6, 50], [1.5, 51], [1.5, 53], [-2, 58], [-6, 58], [-5, 54], [-6, 50]],
  [[-10, 52], [-6, 52], [-6, 55], [-10, 54], [-10, 52]],
  // Europe + Scandinavia
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [9, 57], [5, 60],
    [10, 65], [18, 70], [28, 71], [32, 69], [28, 60], [21, 60], [18, 59], [14, 55],
    [20, 55], [24, 57], [28, 60], [32, 60], [38, 65], [45, 68], [60, 69], [60, 52],
    [48, 45], [38, 45], [32, 46], [28, 41], [24, 38], [22, 37], [18, 40], [16, 38],
    [12, 42], [9, 44], [5, 43], [3, 42], [0, 38], [-5, 36], [-9, 37],
  ],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [32, 31],
    [34, 28], [43, 12], [51, 12], [49, 4], [41, -2], [40, -11], [35, -20],
    [32, -27], [28, -33], [20, -35], [18, -34], [14, -22], [12, -12], [9, 4],
    [2, 6], [-8, 5], [-15, 11], [-17, 15],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17], [44, -25]],
  // Asia + Middle East + India + SE Asia
  [
    [27, 41], [36, 37], [35, 31], [38, 22], [44, 13], [55, 17], [60, 22], [56, 26],
    [50, 29], [52, 25], [62, 25], [68, 23], [73, 19], [77, 8], [80, 13], [86, 20],
    [91, 22], [96, 16], [100, 13], [103, 2], [105, 10], [109, 13], [108, 21],
    [114, 22], [120, 25], [122, 31], [120, 36], [124, 39], [127, 35], [129, 38],
    [135, 44], [141, 53], [140, 58], [150, 60], [162, 60], [170, 66], [179, 66],
    [160, 70], [135, 72], [105, 77], [82, 73], [68, 70], [60, 69], [60, 52],
    [48, 45], [42, 42], [27, 41],
  ],
  // Japan
  [[130, 31], [133, 33], [137, 35], [141, 38], [145, 43], [141, 45], [138, 39], [132, 34], [130, 31]],
  // Sumatra / Borneo / Philippines
  [[95, 5], [104, -5], [106, -6], [98, 2], [95, 5]],
  [[109, -3], [117, -3], [118, 5], [112, 2], [109, -3]],
  [[120, 14], [123, 18], [126, 8], [122, 7], [120, 14]],
  // Australia
  [
    [114, -22], [122, -17], [130, -12], [136, -12], [137, -15], [141, -12], [145, -15],
    [151, -23], [153, -28], [150, -37], [145, -39], [138, -35], [131, -32], [121, -34],
    [115, -34], [114, -27], [114, -22],
  ],
  // New Zealand
  [[167, -46], [172, -43], [178, -38], [174, -36], [171, -41], [167, -46]],
  // Antarctica rim
  [[-180, -72], [-120, -74], [-60, -64], [0, -70], [60, -68], [120, -67], [180, -72], [180, -90], [-180, -90], [-180, -72]],
];

function drawLandPolygons(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fillStyle: string,
  strokeStyle?: string
) {
  ctx.fillStyle = fillStyle;
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 1.6;
  }

  for (const poly of LANDMASS_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([lng, lat], i) => {
      const x = ((lng + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    if (strokeStyle) ctx.stroke();
  }
}

export function createGlobeTextures(
  darkMode: boolean,
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 2048;
  const height = 1024;

  // 1. Color / Albedo map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (darkMode) {
    oceanGrad.addColorStop(0, '#0a1426');
    oceanGrad.addColorStop(0.5, '#0d1b33');
    oceanGrad.addColorStop(1, '#081120');
  } else {
    oceanGrad.addColorStop(0, '#122947');
    oceanGrad.addColorStop(0.5, '#17375e');
    oceanGrad.addColorStop(1, '#0f233d');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle lat/lon graticule grid
  ctx.strokeStyle = darkMode ? 'rgba(148, 163, 184, 0.12)' : 'rgba(186, 210, 235, 0.16)';
  ctx.lineWidth = 1;
  for (let lng = -150; lng <= 180; lng += 30) {
    const x = ((lng + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Equator highlight
  ctx.strokeStyle = darkMode ? 'rgba(96, 165, 250, 0.25)' : 'rgba(147, 197, 253, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Landmasses
  drawLandPolygons(
    ctx,
    width,
    height,
    darkMode ? '#27364d' : '#d6d0c4',
    darkMode ? '#4b6488' : '#a89f8d'
  );

  // 2. Roughness & Bump maps (linear space)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#555555'; // Ocean smoother (~0.33 roughness)
  rCtx.fillRect(0, 0, 1024, 512);
  drawLandPolygons(rCtx, 1024, 512, '#d8d8d8'); // Land matte (~0.85 roughness)

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, 1024, 512);
  drawLandPolygons(bCtx, 1024, 512, '#a8a8a8', '#ffffff');

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number,
  target = new THREE.Vector3()
): THREE.Vector3 {
  const phi = (lng + 180) * (Math.PI / 180);
  const theta = (90 - lat) * (Math.PI / 180);
  const sinTheta = Math.sin(theta);
  target.set(
    -radius * sinTheta * Math.cos(phi),
    radius * Math.cos(theta),
    radius * sinTheta * Math.sin(phi)
  );
  return target;
}
