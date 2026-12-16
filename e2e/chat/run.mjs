import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
if (!/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(process.env.CHAT_E2E_BACKEND ?? '')) throw new Error('Start the loopback-only backend integration test first (CHAT_E2E_BACKEND required)');
await mkdir('.chat-e2e', { recursive: true });
await build({ entryPoints:['e2e/chat/app.tsx'],bundle:true,outfile:'.chat-e2e/app.js',format:'iife',platform:'browser',target:'es2022',jsx:'automatic',define:{global:'globalThis','process.env.NODE_ENV':'"development"'},logLevel:'silent' });
const server=createServer(async(request,response)=>{
  try {
    if(request.url==='/app.js'||request.url==='/app.css') { response.setHeader('Content-Type',request.url.endsWith('css')?'text/css':'text/javascript');response.end(await readFile(`.chat-e2e${request.url}`)); }
    else { response.setHeader('Content-Type','text/html;charset=utf-8'); response.end('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>그룹 채팅 검증</title><link rel="stylesheet" href="/app.css"><body style="margin:0;background:#fafafa"><div id="root"></div><script src="/app.js"></script></body></html>'); }
  } catch { response.statusCode=500;response.end(); }
});
server.listen(0,'127.0.0.1');await once(server,'listening');
try {
  const child=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test','--config=e2e/chat/playwright.config.ts'],{stdio:'inherit',env:{...process.env,CHAT_E2E_BASE_URL:`http://127.0.0.1:${server.address().port}`}});
  const [code]=await once(child,'exit');process.exitCode=code??1;
} finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
