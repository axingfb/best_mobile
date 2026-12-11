import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const output = process.argv[2];
if (!output) throw new Error('Pass the Pages output directory.');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const release = 'releases/' + revision;
const releaseDir = join(output, release);

await mkdir(releaseDir, {recursive: true});
for (const directory of ['src', 'styles', 'assets']) {
  await cp(directory, join(releaseDir, directory), {recursive: true});
}
// Keep document-relative image URLs used by rendered markup available at the site root.
await cp('assets', join(output, 'assets'), {recursive: true});
const html = await readFile('index.html', 'utf8');
await writeFile(join(output, 'index.html'), html.replace(
  /(["'])(?:\.\/)?(src|styles|assets)\//g,
  (_, quote, directory) => quote + release + '/' + directory + '/'
));
