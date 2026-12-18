/** 在项目根目录运行 node asset/vfx/sync-preview.mjs，更新双击预览所用的本地快照。 */
import { readFile, writeFile } from 'node:fs/promises';
const read = file => readFile(new URL(file,import.meta.url),'utf8');
const registry=JSON.parse(await read('registry.json'));
const entries=registry.filter(item=>item.module.startsWith('./templates/'));
const files=['core/player.js','core/light.js',...entries.map(item=>item.module)];
const results=await Promise.allSettled(files.map(read));
const sources=results.map((result,i)=>{
  if(result.status==='rejected')throw result.reason;
  const src=result.value.replace(/^import \{[^\n]*\} from ['"][.][^\n]*;\s*$/gm,'').replace(/^export function /gm,'function ');
  if(/^(import|export) /m.test(src)||/<\/script/i.test(src))throw Error(`无法内嵌 ${files[i]}`);
  if(i<2)return src;
  return `offlinePlay[${JSON.stringify(entries[i-2].vfx_id)}] = (()=>{\n${src}\nreturn play;\n})();`;
});
const html=await read('preview.html');
const region=/<!-- OFFLINE_START -->[\s\S]*?<!-- OFFLINE_END -->/;
if(!region.test(html))throw Error('找不到离线快照标记');
const block=['<!-- OFFLINE_START -->','<!-- 由 sync-preview.mjs 从本地模块生成 -->','<script>',
  `const offlineRegistry=${JSON.stringify(entries).replaceAll('<','\\u003c')};`,
  'const offlinePlay = {};',...sources,'</script>','<!-- OFFLINE_END -->'].join('\n');
const next=html.replace(region,()=>block);
if(next!==html)await writeFile(new URL('preview.html',import.meta.url),next);
console.log(`离线快照已同步：${entries.length} 个母版`);
