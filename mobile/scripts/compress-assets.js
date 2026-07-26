const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const ASSETS_DIR = path.join(__dirname, '..', 'src', 'assets', 'Img-Telas');
const MAX_WIDTH = 1080;

async function compress() {
  const files = fs.readdirSync(ASSETS_DIR);

  for (const file of files) {
    const filePath = path.join(ASSETS_DIR, file);
    const before = fs.statSync(filePath).size;
    const ext = path.extname(file).toLowerCase();

    if (!['.jpg', '.jpeg', '.png'].includes(ext)) continue;

    const tmpPath = filePath + '.tmp';

    try {
      let pipeline = sharp(filePath).resize({ width: MAX_WIDTH, withoutEnlargement: true });

      if (ext === '.png') {
        pipeline = pipeline.png({ compressionLevel: 9, quality: 75 });
      } else {
        pipeline = pipeline.jpeg({ quality: 72, mozjpeg: true });
      }

      await pipeline.toFile(tmpPath);
      fs.renameSync(tmpPath, filePath);

      const after = fs.statSync(filePath).size;
      const pct = Math.round((1 - after / before) * 100);
      console.log(`${file}: ${(before/1024).toFixed(0)}KB → ${(after/1024).toFixed(0)}KB (-${pct}%)`);
    } catch (e) {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      console.error(`Erro em ${file}:`, e.message);
    }
  }

  console.log('\nCompressão concluída.');
}

compress();
