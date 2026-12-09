// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Regenerates the raster branding assets from the DEVSPACE source vectors.
// Usage: node scripts/devspace_branding.mjs
// The companion Python step writes ICO, ICNS, BMP and document icons.

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const sourceDir = path.join(root, "configs", "branding-src", "devspace");
const mark = await fs.readFile(path.join(sourceDir, "devspace-mark.svg"));
const privateMark = await fs.readFile(
  path.join(sourceDir, "devspace-private.svg")
);
const brandDirs = ["release", "twilight"].map(name =>
  path.join(root, "configs", "branding", name)
);

const logo = await sharp(mark).resize(1024, 1024).png().toBuffer();

for (const brandDir of brandDirs) {
  await fs.mkdir(brandDir, { recursive: true });
  const logoFile = path.join(brandDir, "logo1024.png");
  await fs.writeFile(logoFile, logo);

  for (const size of [
    16, 22, 24, 32, 48, 64, 128, 256, 512,
  ]) {
    await sharp(logo)
      .resize(size, size)
      .png()
      .toFile(path.join(brandDir, `logo${size}.png`));
  }
  await fs.copyFile(logoFile, path.join(brandDir, "logo.png"));
  await fs.copyFile(logoFile, path.join(brandDir, "logo-mac.png"));

  // macOS dock icons use transparent breathing room around the mask.
  const macIcon = await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: await sharp(logo).resize(820, 820).png().toBuffer(),
        left: 102,
        top: 102,
      },
    ])
    .png()
    .toBuffer();
  await fs.writeFile(path.join(brandDir, "logo-mac.png"), macIcon);

  const visualElements = await sharp({
    create: {
      width: 1042,
      height: 1046,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: await sharp(logo).resize(720, 720).png().toBuffer(),
        left: 161,
        top: 163,
      },
    ])
    .png()
    .toBuffer();
  await fs.writeFile(
    path.join(brandDir, "VisualElements_150.png"),
    visualElements
  );
  await fs.writeFile(
    path.join(brandDir, "VisualElements_70.png"),
    visualElements
  );

  const contentDir = path.join(brandDir, "content");
  await fs.mkdir(contentDir, { recursive: true });
  await fs.writeFile(
    path.join(contentDir, "about-logo.png"),
    await sharp(logo).resize(512, 512).png().toBuffer()
  );
  await fs.writeFile(
    path.join(contentDir, "about-logo@2x.png"),
    await sharp(logo).resize(1024, 1024).png().toBuffer()
  );
  await fs.writeFile(
    path.join(contentDir, "about-logo-private.png"),
    await sharp(privateMark).resize(512, 512).png().toBuffer()
  );
  await fs.writeFile(
    path.join(contentDir, "about-logo-private@2x.png"),
    await sharp(privateMark).resize(1024, 1024).png().toBuffer()
  );
  await fs.writeFile(
    path.join(contentDir, "about-logo.svg"),
    await fs.readFile(path.join(sourceDir, "devspace-mark.svg"))
  );
  await fs.writeFile(
    path.join(contentDir, "about-logo-private.svg"),
    await fs.readFile(path.join(sourceDir, "devspace-private.svg"))
  );
  await fs.writeFile(
    path.join(contentDir, "about-wordmark.svg"),
    await fs.readFile(path.join(sourceDir, "devspace-wordmark.svg"))
  );
  await fs.writeFile(
    path.join(contentDir, "firefox-wordmark.svg"),
    await fs.readFile(path.join(sourceDir, "devspace-wordmark.svg"))
  );

  await fs.writeFile(
    path.join(brandDir, "PrivateBrowsing_150.png"),
    await sharp(privateMark).resize(270, 270).png().toBuffer()
  );
  await fs.writeFile(
    path.join(brandDir, "PrivateBrowsing_70.png"),
    await sharp(privateMark).resize(126, 126).png().toBuffer()
  );

  await fs.copyFile(
    path.join(sourceDir, "devspace-mark.svg"),
    path.join(brandDir, "devspace-mark.svg")
  );
  await fs.writeFile(
    path.join(brandDir, "MacOSInstaller.svg"),
    `<svg width="320" height="130" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="100" x="10" y="15" rx="18" style="fill:#11161e"/><image href="devspace-mark.svg" x="24" y="29" width="72" height="72"/><text x="112" y="72" font-family="Segoe UI, sans-serif" font-size="24" font-weight="700" letter-spacing="2" fill="#e9eef5">DEVSPACE</text></svg>`
  );
}

console.log("DEVSPACE PNG/SVG branding assets generated.");
