const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
process.chdir(path.join(__dirname, '..'))
const source = require('../../src/data/art_assets.json')
const additional = fs.existsSync('additional_assets.json') ? JSON.parse(fs.readFileSync('additional_assets.json','utf8')) : []
const assets = [...source.assets, ...additional]
const batches = fs.readdirSync('prompts').filter(name => name.endsWith('.json')).map(name => {
 const file = 'prompts/'+name
 return {...JSON.parse(fs.readFileSync(file,'utf8')), modified:fs.statSync(file).mtimeMs}
}).filter(batch=>fs.existsSync('sheets/'+batch.name+'.png')).sort((left,right)=>left.modified-right.modified)
const counts = {}
const hashes = new Set()
function dimensions(buffer){return buffer.readUInt32BE(16)+'x'+buffer.readUInt32BE(20)}
for (const [index, asset] of assets.entries()){
 asset.path = 'assets/'+asset.category+'/'+asset.asset_id+'.png'
 asset.status = 'planned'
 if (fs.existsSync(asset.path)){
  const buffer = fs.readFileSync(asset.path)
  asset.sha256 = crypto.createHash('sha256').update(buffer).digest('hex')
  if(hashes.has(asset.sha256) || dimensions(buffer)!==asset.size || buffer.toString('ascii',1,4)!=='PNG')throw Error(asset.path)
  hashes.add(asset.sha256)
  const batch = batches.findLast(batch=>batch.ids.includes(index)&&!batch.skip?.includes(index))
  if(batch){
   asset.method = batch.image ? 'Cindy Art 重彩，分切并重采样' : 'Cindy Art 生成，分切并重采样'
   asset.recipe = 'prompts/'+batch.name+'.json'
   asset.source = 'sheets/'+batch.name+'.png'
   asset.sheetSize = dimensions(fs.readFileSync(asset.source))
   asset.cell = 1+batch.ids.indexOf(index)
   asset.prompt = batch.prompt.split('\n')[asset.cell]
  }else{
   if(![354,355,356,358].includes(index))throw Error(asset.path)
   asset.recipe='tools/Hud.cs'
   asset.method='System.Drawing 原生尺寸静态图层'
   asset.prompt=asset.description
  }
  asset.status='done'
 }
 for(const key of [asset.priority,asset.category,'total',index<359?'original':'additional']){
  counts[key]??={done:0,planned:0}
  counts[key][asset.status]++
 }
}
fs.writeFileSync('manifest.json',JSON.stringify({meta:source.meta,scope:'2D 设定稿与静态图层。尺寸为导出像素，原图尺寸见 sheetSize。追加8张提前失败变体。',counts,assets},null,2))
fs.writeFileSync('remaining.md','# 待制作清单\n\n'+['P0','P1','P2'].map(priority=>'## '+priority+'\n\n'+assets.filter(asset=>asset.priority===priority&&asset.status==='planned').map(asset=>'- '+asset.asset_id+'　'+asset.name).join('\n')).join('\n\n'))
console.log(counts)
