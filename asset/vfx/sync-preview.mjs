/** 在项目根目录运行 node asset/vfx/sync-preview.mjs，更新双击预览所用的本地快照。 */
import { readFile, writeFile } from 'node:fs/promises';
const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const entries = JSON.parse(await read('registry.json'));
const shared = ['core/player.js', 'core/light.js'];
const files = [...shared, ...entries.map(item => item.module)];

// 正式模块按 import.meta.url 加载纹理。file: 预览把同一张本地图打包在 HTML 内，
// 无需 fetch、本地服务器或第三方打包器。只能内嵌 media/ 下的相对图像路径。
async function bundle(file, i) {
  const source = await read(file);
  let src = source.replace(/^import \{[^\n]*\} from ['"]\.\.\/core\/(player|light)\.js['"];\s*$/gm, '')
    .replace(/^export function /gm, 'function ');
  const localImage = /new URL\(['"](\.\.\/media\/[a-zA-Z0-9_/-]+\.(png|webp))['"],\s*import\.meta\.url\)\.href/g;
  for (const [match, path, type] of src.matchAll(localImage)) {
    const bytes = await readFile(new URL(path, new URL(file, import.meta.url)));
    src = src.replace(match, `'data:image/${type};base64,${bytes.toString('base64')}'`);
  }
  if (/^(import|export) |import\.meta|<\/script/im.test(src)) {
    throw Error(`无法内嵌 ${file}`);
  }
  if (i < shared.length) return src;
  const entry = entries[i - shared.length];
  return `offlinePlay[${JSON.stringify(entry.vfx_id)}] = (()=>{\n${src}\nreturn play;\n})();`;
}
const sources = await Promise.all(files.map(bundle));
const html = await read('preview.html');
const region = /<!-- OFFLINE_START -->[\s\S]*?<!-- OFFLINE_END -->/;
if (!region.test(html)) throw Error('找不到离线快照标记');
const block = ['<!-- OFFLINE_START -->', '<!-- 由 sync-preview.mjs 从本地模块生成 -->', '<script>',
  `const offlineRegistry=${JSON.stringify(entries).replaceAll('<','\\u003c')};`,
  'const offlinePlay = {};', ...sources, '</script>', '<!-- OFFLINE_END -->'].join('\n');
const next = html.replace(region, () => block);
if (next !== html) await writeFile(new URL('preview.html', import.meta.url), next);
console.log(`离线快照已同步，共 ${entries.length} 个特效`);
