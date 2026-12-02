#!/usr/bin/env node
// The macOS menu-bar icon: the small brand mark as a template image (black on
// transparent; macOS tints it for light and dark menu bars). 44 px = 22 pt @2x.
// node scripts/brand/tray-template.mjs → src-tauri/icons/tray-template.png
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('DOCS/brand/sonora-mark-small-bone.svg', 'utf8').replaceAll('#ECE7DF', '#000000');
const SIZE = 44;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
// The mark fills 72% of its 200 box vertically; draw it a little larger so it reads at menu-bar size.
await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${SIZE}" height="${SIZE}" style="display:block;transform:scale(1.15)" `)}</body></html>`);
await p.screenshot({ path: 'src-tauri/icons/tray-template.png', omitBackground: true });
await b.close();
console.log('src-tauri/icons/tray-template.png');
