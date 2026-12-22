import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const {outputFiles} = await build({entryPoints:['src/main.tsx'], write:false, outdir:'preview',
  loader:{'.zip':'dataurl'},format:'iife', bundle:true, minify:true, jsx:'automatic', define:{'process.env.NODE_ENV':'"production"'}})
const asset=ext=>outputFiles.find(f=>f.path.endsWith(ext)).text
const doc = (await readFile('index.html','utf8'))
  .replace('</head>',()=>'<style>'+asset('.css')+'</style></head>')
  .replace('<script type="module" src="/src/main.tsx"></script>',()=>'<script>'+asset('.js').replace(/<\/script/gi,'<\\/script')+'</script>')
await mkdir('preview',{recursive:true})
await writeFile('preview/Customer-Zero.html', doc)
