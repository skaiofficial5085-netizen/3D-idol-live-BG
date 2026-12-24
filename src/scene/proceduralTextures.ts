import * as THREE from 'three';

/**
 * Procedural Carrara Marble Albedo Texture
 */
export function createMarbleAlbedoTexture(renderer?: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base warm-white stone
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#f9fafb');
  baseGrad.addColorStop(0.5, '#f3f4f6');
  baseGrad.addColorStop(1, '#edf0f4');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Micro crystalline grain
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (Math.random() - 0.5) * 8;
    data[i] = Math.min(255, Math.max(0, data[i] + grain));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + grain));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + grain));
  }
  ctx.putImageData(imgData, 0, 0);

  // Delicate grey & golden veins
  const drawVein = (color: string, width: number, alpha: number) => {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = 0;
    ctx.moveTo(x, y);

    while (y < size) {
      const stepY = Math.random() * 40 + 20;
      y += stepY;
      x += (Math.random() - 0.5) * 60;
      ctx.lineTo(x, y);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.filter = 'blur(4px)';
    ctx.stroke();
    ctx.filter = 'none';
    ctx.globalAlpha = 1.0;
  };

  // Broad soft grey clouds
  for (let i = 0; i < 12; i++) {
    drawVein('#94a3b8', Math.random() * 24 + 12, 0.12);
  }

  // Crisp fine veins
  for (let i = 0; i < 28; i++) {
    drawVein('#64748b', Math.random() * 4 + 1.5, 0.18);
  }

  // Rare warm golden hairline veins
  for (let i = 0; i < 8; i++) {
    drawVein('#d97706', Math.random() * 2 + 1, 0.09);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (renderer) {
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  return texture;
}

/**
 * Procedural Marble Roughness Texture (varying glossiness for realistic light bounce)
 */
export function createMarbleRoughnessTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Polished marble has low roughness (~0.12)
  ctx.fillStyle = '#222222';
  ctx.fillRect(0, 0, size, size);

  // Veins are slightly rougher (~0.28)
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < size) {
      y += Math.random() * 40 + 15;
      x += (Math.random() - 0.5) * 50;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#444444';
    ctx.lineWidth = Math.random() * 8 + 3;
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

/**
 * Procedural Plaster / Travertine Fine Bump Map
 */
export function createPlasterBumpTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const val = 128 + (Math.random() - 0.5) * 36;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  return texture;
}

/**
 * Soft Radial Glow Sprite Texture for Light Halos & Lantern
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.15, 'rgba(255, 250, 240, 0.7)');
  grad.addColorStop(0.4, 'rgba(255, 240, 220, 0.25)');
  grad.addColorStop(0.7, 'rgba(255, 230, 200, 0.06)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

/**
 * Soft Radial Contact Shadow Texture
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}
