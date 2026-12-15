import {cp, lstat, mkdir, readFile, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const output = process.argv[2];
if (!output) throw new Error('Pass the Pages output directory.');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const release = 'releases/' + revision;
const releaseDir = join(output, release);

await mkdir(releaseDir, {recursive: true});
const resourceOptions = {
  recursive: true,
  filter: async source => !/\.md$/i.test(source) && !(await lstat(source)).isSymbolicLink(),
};
for (const directory of ['src', 'styles', 'assets']) {
  await cp(directory, join(releaseDir, directory), resourceOptions);
  // Cached HTML from before versioning still requests these root paths.
  await cp(directory, join(output, directory), resourceOptions);
}
// The reader resolves its Markdown next to its own versioned resource tree.
const requirements = 'REQUIREMENTS.md';
if (!(await lstat(requirements)).isFile()) throw new Error('Expected a regular REQUIREMENTS.md file.');
const document = await readFile(requirements);
await writeFile(join(releaseDir, requirements), document);
await writeFile(join(output, requirements), document);
const html = await readFile('index.html', 'utf8');
await writeFile(join(output, 'index.html'), html.replace(
  /(["'])(\.\/)?(src|styles|assets)\//g,
  (_, quote, relativePrefix = '', directory) => quote + relativePrefix + release + '/' + directory + '/'
));
