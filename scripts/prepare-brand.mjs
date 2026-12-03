import sharp from 'sharp';
import fs from 'node:fs/promises';
const input = 'assets/logo-aquarela.PNG';
const output = 'public/brand';
await fs.mkdir(output, { recursive: true });
const metadata = await sharp(input).metadata();
if (metadata.width === undefined || metadata.height === undefined)
  throw new Error('Não foi possível ler as dimensões da logo original');
// A última coluna é a linha opaca/escura espúria fornecida no original.
// Removemos somente essa coluna antes de aparar as margens brancas externas.
const withoutStrayBorder = await sharp(input)
  .extract({
    left: 0,
    top: 0,
    width: metadata.width - 1,
    height: metadata.height,
  })
  .png()
  .toBuffer();
const trimmed = await sharp(withoutStrayBorder)
  .trim({ background: { r: 255, g: 255, b: 255, alpha: 1 }, threshold: 8 })
  .png()
  .toBuffer();
const trimmedMetadata = await sharp(trimmed).metadata();
if (!trimmedMetadata.width || !trimmedMetadata.height)
  throw new Error('Não foi possível ler o derivado aparado');
await fs.writeFile(`${output}/logo-aquarela.png`, trimmed);
for (const width of [360, 400, 440, 660, 880])
  await sharp(trimmed)
    .resize({ width, withoutEnlargement: true })
    .png()
    .toFile(`${output}/logo-aquarela-${width}.png`);

// Derivado autorizado do símbolo circular, sem redesenho ou recoloração.
// A marca aparada mantém o símbolo à esquerda; a largura é calculada pela
// altura para continuar reproduzível se as margens externas forem ajustadas.
// O texto do wordmark começa depois de x≈232 no derivado 731x213; 219px
// preserva o símbolo completo sem carregar qualquer fragmento de AQUARELA.
const symbolWidth = Math.min(trimmedMetadata.width, 219);
const symbol = await sharp(trimmed)
  .extract({
    left: 0,
    top: 0,
    width: symbolWidth,
    height: trimmedMetadata.height,
  })
  .png()
  .toBuffer();
// O símbolo vem sobre fundo branco. Para o ícone não aparecer como um quadrado
// branco na aba, o branco vira transparência. As cores da marca têm sempre um
// canal próximo de zero, então ficam opacas; só o branco e a borda suavizada
// (mistura de cor com branco) ganham alfa, com a cor original recuperada.
const { data: symbolPixels, info: symbolInfo } = await sharp(symbol)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const OPAQUE_DISTANCE = 200;
for (let i = 0; i < symbolPixels.length; i += 4) {
  const distance =
    255 - Math.min(symbolPixels[i], symbolPixels[i + 1], symbolPixels[i + 2]);
  const alpha = Math.min(1, distance / OPAQUE_DISTANCE);
  if (alpha === 0) {
    symbolPixels.fill(0, i, i + 4);
    continue;
  }
  for (let c = 0; c < 3; c++) {
    const unblended = 255 - (255 - symbolPixels[i + c]) / alpha;
    symbolPixels[i + c] = Math.max(0, Math.min(255, Math.round(unblended)));
  }
  symbolPixels[i + 3] = Math.round(alpha * symbolPixels[i + 3]);
}
const transparentSymbol = await sharp(symbolPixels, { raw: symbolInfo })
  .trim({ threshold: 1 })
  .png()
  .toBuffer();

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

// Favicons: o símbolo fica sobre um disco branco, como na logo (os espaços
// entre as faixas continuam brancos), e só o lado de fora do círculo é
// transparente. Um contorno sutil define o disco em abas claras sem formar um
// quadrado; em abas escuras o disco branco já se destaca sozinho.
async function discIcon(size) {
  const strokeWidth = Math.max(1, size * 0.025);
  const radius = size / 2 - strokeWidth / 2 - 0.25;
  const disc = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
        `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="#ffffff" ` +
        `stroke="rgba(20,30,60,0.12)" stroke-width="${strokeWidth}"/></svg>`,
    ),
  )
    .png()
    .toBuffer();
  const inner = Math.round(size * 0.78);
  const offset = Math.round((size - inner) / 2);
  const symbolImage = await sharp(transparentSymbol)
    .resize(inner, inner, { fit: 'contain', background: TRANSPARENT })
    .png()
    .toBuffer();
  return sharp(disc)
    .composite([{ input: symbolImage, left: offset, top: offset }])
    .png()
    .toBuffer();
}

for (const [filename, size] of [
  ['favicon-32.png', 32],
  ['favicon-192.png', 192],
  ['favicon-512.png', 512],
]) {
  await sharp(await discIcon(size)).toFile(`public/${filename}`);
}

// O ícone da Apple precisa de fundo opaco; o iOS recorta os cantos sozinho.
const appleSize = 180;
const appleMargin = Math.round(appleSize * 0.12);
await sharp(transparentSymbol)
  .resize(appleSize - appleMargin * 2, appleSize - appleMargin * 2, {
    fit: 'contain',
    background: TRANSPARENT,
  })
  .extend({
    top: appleMargin,
    bottom: appleMargin,
    left: appleMargin,
    right: appleMargin,
    background: TRANSPARENT,
  })
  .flatten({ background: { r: 255, g: 255, b: 255 } })
  .png()
  .toFile('public/apple-touch-icon.png');
