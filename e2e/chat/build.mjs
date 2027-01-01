import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';

// 실제 화면과 같은 Tailwind 스타일로 채팅 컴포넌트만 묶는다.
export async function buildHarness(outdir = '.chat-e2e') {
  await mkdir(outdir, { recursive: true });
  const globals = 'src/app/globals.css';
  const [css] = await Promise.all([
    readFile(globals, 'utf8').then(source => postcss([tailwind()]).process(source, { from: globals, to: `${outdir}/app.css` })),
    build({ entryPoints: ['e2e/chat/app.tsx'], bundle: true, outfile: `${outdir}/app.js`, format: 'iife', platform: 'browser', target: 'es2022', jsx: 'automatic', logLevel: 'silent',
      define: { global: 'globalThis', 'process.env.NODE_ENV': '"development"', 'process.env.__NEXT_IMAGE_OPTS': 'undefined', 'process.env': '{}' } }),
  ]);
  await writeFile(`${outdir}/app.css`, css.css);
}
