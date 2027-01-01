import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const backend = process.argv[2];
if (!backend) throw new Error('Usage: node scripts/syncGroupChatEngine.mjs /path/to/mogakjak-be');
const files = ['recovery.mjs', 'recovery.d.mts', 'http-transport.mjs', 'http-transport.d.mts', 'stomp-bindings.mjs', 'stomp-bindings.d.mts', 'read-state.mjs', 'read-state.d.mts', 'protocol.mjs'];
const commit = execFileSync('git', ['-C', resolve(backend), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (execFileSync('git', ['-C', resolve(backend), 'status', '--porcelain', '--', 'clients/group-chat'], { encoding: 'utf8' }).trim()) throw new Error('Commit backend engine changes before syncing');
const destination = resolve(dirname(fileURLToPath(import.meta.url)), '../src/app/_lib/group-chat/engine');
const hashes = [];
for (const file of files) {
  const content = await readFile(resolve(backend, 'clients/group-chat', file));
  await writeFile(resolve(destination, file), content);
  hashes.push(`| ${file} | ${createHash('sha256').update(content).digest('hex')} |`);
}
await writeFile(resolve(destination, 'SOURCE.md'), `# Group chat engine source

Copied from [mogakjak-be ${commit}](https://github.com/mogakjak/mogakjak-be/tree/${commit}/clients/group-chat).

Update with \`node scripts/syncGroupChatEngine.mjs /path/to/mogakjak-be\` after committing backend engine changes. Runtime files and declarations are copied together; tests stay in the backend repository.

| File | SHA-256 |
| --- | --- |
${hashes.join('\n')}
`);
