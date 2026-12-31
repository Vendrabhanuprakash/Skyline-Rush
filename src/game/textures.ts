import * as THREE from 'three';
import { BIOMES } from './data';
import type { BiomeId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export interface BiomeTextureSet {
  deckMap: THREE.CanvasTexture;
  deckRoughMap: THREE.CanvasTexture;
  buildingMap: THREE.CanvasTexture;
  holoMap: THREE.CanvasTexture;
}

export class TextureLibrary {
  private maxAniso: number;
  private biomeSets = new Map<BiomeId, BiomeTextureSet>();
  readonly shadowTexture: THREE.CanvasTexture;
  readonly chevronTexture: THREE.CanvasTexture;
  readonly particleTexture: THREE.CanvasTexture;
  readonly ringTexture: THREE.CanvasTexture;
  readonly streakTexture: THREE.CanvasTexture;
  readonly wallRailTexture: THREE.CanvasTexture;
  readonly waterfallTexture: THREE.CanvasTexture;
  readonly solarTexture: THREE.CanvasTexture;
  readonly awningTexture: THREE.CanvasTexture;

  constructor(maxAnisotropy: number) {
    this.maxAniso = Math.max(1, Math.min(8, maxAnisotropy));
    this.shadowTexture = this.createContactShadow();
    this.chevronTexture = this.createChevronTexture();
    this.particleTexture = this.createSoftParticle();
    this.ringTexture = this.createRingTexture();
    this.streakTexture = this.createStreakTexture();
    this.wallRailTexture = this.createWallRailTexture();
    this.waterfallTexture = this.createWaterfallTexture();
    this.solarTexture = this.createSolarPanelTexture();
    this.awningTexture = this.createMarketAwningTexture();
  }

  private configure(tex: THREE.CanvasTexture, isColor: boolean, repeatX = 1, repeatY = 1) {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAniso;
    tex.needsUpdate = true;
    return tex;
  }

  getBiomeTextures(biomeId: BiomeId): BiomeTextureSet {
    const existing = this.biomeSets.get(biomeId);
    if (existing) return existing;

    const b = BIOMES[biomeId];
    const [dc, dctx] = makeCanvas(512, 512);
    dctx.fillStyle = b.deckPrimary;
    dctx.fillRect(0, 0, 512, 512);

    // Rich surface patterning per biome
    if (biomeId === 'sky_gardens') {
      // Warm travertine pavers with inset terracotta & teal mosaic runners
      for (let y = 0; y < 512; y += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < 544; x += 64) {
          const shade = ((x * 7 + y * 13) % 16) - 8;
          dctx.fillStyle = `rgb(${232 + shade}, ${228 + shade}, ${216 + shade})`;
          dctx.fillRect(x + offset + 2, y + 2, 60, 60);
        }
      }
      // Lush moss & grass inlay along outer curbs
      dctx.fillStyle = '#3f8f63';
      dctx.fillRect(0, 0, 26, 512);
      dctx.fillRect(486, 0, 26, 512);
      // Center stone mosaic runner
      dctx.fillStyle = 'rgba(24, 155, 145, 0.22)';
      dctx.fillRect(216, 0, 80, 512);
    } else if (biomeId === 'neon_district') {
      // Dark brushed wet transit deck with subtle amber & cyan embedded light strips
      dctx.fillStyle = '#1b2436';
      dctx.fillRect(0, 0, 512, 512);
      dctx.strokeStyle = 'rgba(110, 155, 215, 0.14)';
      dctx.lineWidth = 2;
      for (let y = 0; y < 512; y += 64) {
        dctx.beginPath(); dctx.moveTo(0, y); dctx.lineTo(512, y); dctx.stroke();
      }
      for (let x = 0; x < 512; x += 64) {
        dctx.beginPath(); dctx.moveTo(x, 0); dctx.lineTo(x, 512); dctx.stroke();
      }
      dctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
      dctx.fillRect(10, 0, 8, 512);
      dctx.fillRect(494, 0, 8, 512);
      dctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      for (let y = 0; y < 512; y += 64) {
        dctx.fillRect(24, y + 8, 6, 34);
        dctx.fillRect(482, y + 8, 6, 34);
      }
      // Subtle wet sheen puddles
      for (let i = 0; i < 18; i++) {
        dctx.fillStyle = 'rgba(56, 189, 248, 0.05)';
        dctx.beginPath();
        dctx.ellipse((i * 89) % 440 + 36, (i * 137) % 460 + 26, 26, 48, 0, 0, Math.PI * 2);
        dctx.fill();
      }
    } else if (biomeId === 'solar_canyon') {
      // Riveted industrial steel walkway with warm sandstone dust wear
      dctx.fillStyle = '#4e545c';
      dctx.fillRect(0, 0, 512, 512);
      dctx.fillStyle = 'rgba(218, 146, 86, 0.16)';
      for (let i = 0; i < 40; i++) {
        dctx.fillRect((i * 71) % 480, (i * 93) % 480, 48, 22);
      }
      dctx.strokeStyle = 'rgba(22, 26, 32, 0.45)';
      dctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 64) {
        dctx.beginPath(); dctx.moveTo(0, y); dctx.lineTo(512, y); dctx.stroke();
      }
      // Diamond plate tread bars
      dctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let y = 12; y < 512; y += 32) {
        for (let x = 36; x < 476; x += 32) {
          dctx.fillRect(x, y, 10, 4);
        }
      }
      dctx.fillStyle = '#d97706';
      dctx.fillRect(0, 0, 22, 512);
      dctx.fillRect(490, 0, 22, 512);
    } else {
      // Frozen Heights: frosted slate & snow-dusted walkway planks
      dctx.fillStyle = '#cddceb';
      dctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 32) {
        dctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(90, 128, 165, 0.18)' : 'rgba(255, 255, 255, 0.32)';
        dctx.fillRect(28, y + 2, 456, 26);
      }
      // Crisp glacier snow drifts along edges
      dctx.fillStyle = '#f2f7fc';
      dctx.fillRect(0, 0, 38, 512);
      dctx.fillRect(474, 0, 38, 512);
      dctx.fillStyle = '#4893c7';
      dctx.fillRect(38, 0, 8, 512);
      dctx.fillRect(466, 0, 8, 512);
    }

    // Crisp lane dividers aligned precisely with 3 lanes across 10.2m deck
    const laneDiv1 = Math.round(((5.1 - 1.4) / 10.2) * 512);
    const laneDiv2 = Math.round(((5.1 + 1.4) / 10.2) * 512);
    dctx.fillStyle = biomeId === 'neon_district' ? 'rgba(34, 211, 238, 0.72)' : 'rgba(255, 255, 255, 0.68)';
    for (let y = 12; y < 512; y += 64) {
      dctx.fillRect(laneDiv1 - 3, y, 6, 34);
      dctx.fillRect(laneDiv2 - 3, y, 6, 34);
    }

    const deckMap = this.configure(new THREE.CanvasTexture(dc), true, 1, 3);

    // Roughness map
    const [rc, rctx] = makeCanvas(256, 256);
    rctx.fillStyle = biomeId === 'frozen_heights' ? '#464646' : biomeId === 'neon_district' ? '#585858' : '#b2b2b2';
    rctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const s = biomeId === 'neon_district' ? 60 + (i % 80) : 135 + (i % 70);
      rctx.fillStyle = `rgb(${s},${s},${s})`;
      rctx.fillRect((i * 47) % 256, (i * 83) % 256, 22, 24);
    }
    const deckRoughMap = this.configure(new THREE.CanvasTexture(rc), false, 1, 3);

    // Building facade texture with architectural depth
    const [bc, bctx] = makeCanvas(256, 512);
    bctx.fillStyle = b.buildingBase;
    bctx.fillRect(0, 0, 256, 512);
    for (let y = 22; y < 500; y += 40) {
      bctx.fillStyle = b.buildingTrim;
      bctx.fillRect(0, y - 8, 256, 6);
      for (let x = 14; x < 242; x += 34) {
        const lit = ((x * 17 + y * 11) % 9) > 3;
        bctx.fillStyle = lit ? b.windowColor : 'rgba(18, 28, 42, 0.5)';
        bctx.fillRect(x, y, 22, 24);
        if (biomeId === 'sky_gardens' && (x + y) % 102 === 0) {
          // Small balcony greenery hint
          bctx.fillStyle = '#3a9160';
          bctx.fillRect(x - 2, y + 20, 26, 8);
        }
      }
    }
    const buildingMap = this.configure(new THREE.CanvasTexture(bc), true, 1, 2);

    // Abstract geometric signage texture (zero words)
    const [hc, hctx] = makeCanvas(256, 128);
    hctx.fillStyle = biomeId === 'neon_district' ? '#09182e' : b.buildingTrim;
    hctx.fillRect(0, 0, 256, 128);
    hctx.strokeStyle = b.accentHex;
    hctx.lineWidth = 6;
    hctx.strokeRect(8, 8, 240, 112);
    hctx.fillStyle = b.accentHex;
    hctx.beginPath();
    hctx.arc(72, 64, 30, 0, Math.PI * 2);
    hctx.fill();
    hctx.fillStyle = '#09182e';
    hctx.beginPath();
    hctx.moveTo(60, 48); hctx.lineTo(88, 64); hctx.lineTo(60, 80); hctx.closePath();
    hctx.fill();
    hctx.fillStyle = b.deckLine;
    hctx.fillRect(126, 36, 94, 14);
    hctx.fillRect(126, 62, 72, 14);
    hctx.fillRect(126, 88, 84, 8);
    const holoMap = this.configure(new THREE.CanvasTexture(hc), true, 1, 1);

    const set: BiomeTextureSet = { deckMap, deckRoughMap, buildingMap, holoMap };
    this.biomeSets.set(biomeId, set);
    return set;
  }

  private createContactShadow(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(6, 12, 24, 0.62)');
    g.addColorStop(0.55, 'rgba(6, 12, 24, 0.28)');
    g.addColorStop(1, 'rgba(6, 12, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createChevronTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#1e2736';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#f59e0b';
    for (let x = -64; x < 320; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 26, 0); ctx.lineTo(x + 66, 128); ctx.lineTo(x + 40, 128);
      ctx.closePath();
      ctx.fill();
    }
    return this.configure(new THREE.CanvasTexture(c), true, 1, 1);
  }

  private createWallRailTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#142238';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#0fb9a8';
    ctx.fillRect(0, 16, 256, 12);
    ctx.fillRect(0, 100, 256, 12);
    ctx.fillStyle = '#fbbf24';
    for (let x = 20; x < 240; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 42); ctx.lineTo(x + 24, 64); ctx.lineTo(x, 86);
      ctx.lineTo(x + 14, 86); ctx.lineTo(x + 38, 64); ctx.lineTo(x + 14, 42);
      ctx.closePath();
      ctx.fill();
    }
    return this.configure(new THREE.CanvasTexture(c), true, 3, 1);
  }

  private createWaterfallTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(128, 256);
    const g = ctx.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, '#0ea5a5');
    g.addColorStop(0.5, '#67e8f9');
    g.addColorStop(1, '#0ea5a5');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect((i * 19) % 116, (i * 37) % 240, 6 + (i % 6), 44 + (i % 38));
    }
    return this.configure(new THREE.CanvasTexture(c), true, 1, 2);
  }

  private createSolarPanelTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#12305a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    return this.configure(new THREE.CanvasTexture(c), true, 1, 1);
  }

  private createMarketAwningTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 128);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? '#ea580c' : '#fef3c7';
      ctx.fillRect(x, 0, 32, 128);
    }
    return this.configure(new THREE.CanvasTexture(c), true, 1, 1);
  }

  private createSoftParticle(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createRingTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createStreakTexture(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(64, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(24, 0, 16, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  dispose() {
    this.biomeSets.forEach((s) => {
      s.deckMap.dispose();
      s.deckRoughMap.dispose();
      s.buildingMap.dispose();
      s.holoMap.dispose();
    });
    this.biomeSets.clear();
    this.shadowTexture.dispose();
    this.chevronTexture.dispose();
    this.particleTexture.dispose();
    this.ringTexture.dispose();
    this.streakTexture.dispose();
    this.wallRailTexture.dispose();
    this.waterfallTexture.dispose();
    this.solarTexture.dispose();
    this.awningTexture.dispose();
  }
}

export function createSkyDomeMaterial(topColor: number, horizonColor: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(topColor) },
      uHorizonColor: { value: new THREE.Color(horizonColor) },
      uSunDir: { value: new THREE.Vector3(0.42, 0.36, -0.82).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos - cameraPosition);
        float h = dir.y;
        float t = smoothstep(-0.12, 0.44, h);
        vec3 col = mix(uHorizonColor, uTopColor, t);
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 24.0) * 0.16;
        col += vec3(1.0, 0.97, 0.9) * pow(sunAmt, 600.0) * 0.48;
        float low = 1.0 - smoothstep(-0.38, 0.08, h);
        col = mix(col, uHorizonColor * 0.92, low * 0.48);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
