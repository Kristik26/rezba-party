import * as THREE from "three";

const MAX_ISLANDS = 6;

/**
 * Lehký stylizovaný GLSL shader pro oceán i středové jezírko (inspirace: Mario Party / Wind Waker).
 * - Žádná opakující se textura kruhů — plynulé duální sínusové kaustické vlny.
 * - V oceán módu: tyrkysová mělčina kolem všech ostrovů + animovaná bílá pěna u břehů + horizontální mlha.
 * - V pond módu: průzračné smaragdovo-tyrkysové jezírko s jemnou pěnou u břehu.
 */
export function createStylizedWaterMaterial({
  deepColor = 0x0c578a,
  midColor = 0x0e80a8,
  shallowColor = 0x22d3ee,
  foamColor = 0xf0f9ff,
  fogColor = 0x0e5e8a,
  fogNear = 78,
  fogFar = 185,
  islands = [],
  pondMode = false,
  pondCenter = { x: 0, z: 0 },
  pondRadius = 4.0,
} = {}) {
  const islandVecs = [];
  for (let i = 0; i < MAX_ISLANDS; i++) {
    const isl = islands[i];
    if (isl) {
      islandVecs.push(new THREE.Vector4(isl.x, isl.z, isl.rx + 1.15, isl.rz + 1.15));
    } else {
      islandVecs.push(new THREE.Vector4(9999, 9999, 1, 1));
    }
  }

  const uniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(deepColor) },
    uMidColor: { value: new THREE.Color(midColor) },
    uShallowColor: { value: new THREE.Color(shallowColor) },
    uFoamColor: { value: new THREE.Color(foamColor) },
    uFogColor: { value: new THREE.Color(fogColor) },
    uFogNear: { value: fogNear },
    uFogFar: { value: fogFar },
    uIslands: { value: islandVecs },
    uIslandCount: { value: Math.min(MAX_ISLANDS, islands.length) },
    uPondMode: { value: pondMode ? 1.0 : 0.0 },
    uPondCenter: { value: new THREE.Vector2(pondCenter.x || 0, pondCenter.z || 0) },
    uPondRadius: { value: pondRadius },
  };

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uPondMode;
    varying vec3 vWorldPos;

    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      if (uPondMode < 0.5) {
        float swell = sin(worldPos.x * 0.12 + uTime * 1.15) * 0.11
                    + cos(worldPos.z * 0.14 - uTime * 0.92) * 0.09;
        worldPos.y += swell;
      } else {
        float ripple = sin(worldPos.x * 1.1 + uTime * 2.1) * 0.018
                     + cos(worldPos.z * 1.2 - uTime * 1.8) * 0.016;
        worldPos.y += ripple;
      }
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform vec3 uDeepColor;
    uniform vec3 uMidColor;
    uniform vec3 uShallowColor;
    uniform vec3 uFoamColor;
    uniform vec3 uFogColor;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform vec4 uIslands[${MAX_ISLANDS}];
    uniform int uIslandCount;
    uniform float uPondMode;
    uniform vec2 uPondCenter;
    uniform float uPondRadius;

    varying vec3 vWorldPos;

    float caustic(vec2 p, float t) {
      float w1 = sin(p.x * 0.42 + t * 1.1 + sin(p.y * 0.36 - t * 0.7));
      float w2 = sin(p.y * 0.48 - t * 0.9 + cos(p.x * 0.32 + t * 0.8));
      float c = abs(w1 + w2) * 0.5;
      return smoothstep(0.68, 0.98, c);
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      float c1 = caustic(xz, uTime);
      float c2 = caustic(xz * 1.45 + vec2(17.3, -9.1), -uTime * 0.85);
      float shimmer = max(c1 * 0.65, c2 * 0.5);

      if (uPondMode > 0.5) {
        float r = length(xz - uPondCenter) / max(0.1, uPondRadius);
        vec3 col = mix(uDeepColor, uShallowColor, smoothstep(0.2, 0.96, r));
        col += vec3(0.75, 0.96, 1.0) * shimmer * 0.24;
        float wave = sin(r * 14.0 - uTime * 2.4 + sin(xz.x * 1.5)) * 0.03;
        float foam = smoothstep(0.84, 0.94, r + wave) * (1.0 - smoothstep(0.99, 1.08, r));
        col = mix(col, uFoamColor, foam * 0.72);
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      // Vzdálenost k nejbližšímu eliptickému pobřeží
      float minD = 10.0;
      for (int i = 0; i < ${MAX_ISLANDS}; i++) {
        if (i >= uIslandCount) break;
        vec4 isl = uIslands[i];
        float d = length((xz - isl.xy) / isl.zw) - 1.0;
        minD = min(minD, d);
      }

      float midBlend = 1.0 - smoothstep(0.05, 1.25, minD);
      float shallowBlend = 1.0 - smoothstep(-0.02, 0.30, minD);
      vec3 col = mix(uDeepColor, uMidColor, midBlend);
      col = mix(col, uShallowColor, shallowBlend * 0.86);

      // Jemné kaustické odlesky
      col += mix(vec3(0.45, 0.82, 1.0), vec3(0.85, 0.98, 1.0), shallowBlend) * shimmer * (0.14 + shallowBlend * 0.14);

      // Pulzující bílá pěna podél břehů všech ostrovů
      float edgeWave = sin(xz.x * 0.42 + xz.y * 0.36 + uTime * 2.1) * 0.024
                     + cos(xz.x * 0.28 - xz.y * 0.44 - uTime * 1.5) * 0.018;
      float dWave = minD + edgeWave;
      float foamMain = 1.0 - smoothstep(0.00, 0.085, abs(dWave - 0.032));
      float foamOuter = (1.0 - smoothstep(0.00, 0.045, abs(dWave - 0.135))) * 0.55;
      float foam = clamp(max(foamMain, foamOuter), 0.0, 1.0);
      col = mix(col, uFoamColor, foam * 0.82);

      // Jemný přechod do mlhy na horizontu
      float camDist = length(xz - cameraPosition.xz);
      float fogF = smoothstep(uFogNear, uFogFar, camDist);
      col = mix(col, uFogColor, fogF * 0.92);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    fog: false,
  });
}

export function updateWaterMaterial(mat, elapsed) {
  if (mat?.uniforms?.uTime) {
    mat.uniforms.uTime.value = elapsed;
  }
}
