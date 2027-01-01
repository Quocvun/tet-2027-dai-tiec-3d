const fs=require('node:fs');
const path=require('node:path');
const esbuild=require(process.argv[2]||'esbuild');
const root=__dirname;
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const write=(name,data)=>fs.writeFileSync(path.join(root,name),data);
const bundle=(entry,format,extra={})=>esbuild.buildSync({
  absWorkingDir:root,entryPoints:[entry],bundle:true,write:false,
  platform:'browser',format,minify:true,legalComments:'inline',
  nodePaths:process.argv[2]?[path.dirname(path.resolve(process.argv[2]))]:[],
  define:{'process.env.NODE_ENV':'"production"'},...extra
}).outputFiles[0].text;
const ui=bundle('ui.jsx','iife');
const scene=bundle('scene.js','esm',{external:['three','three/*']});
const assets={
  portrait:'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'assets/ho-chi-minh.jpg')).toString('base64'),
  font:JSON.parse(read('assets/helvetiker_bold.typeface.json')),
  hdr:fs.readFileSync(path.join(root,'assets/night_bridge_1k.hdr')).toString('base64')
};
const css=read('styles.css').replace(/url\('\.\/assets\/([^']+)'\)/g,(_,name)=>{
  const data=fs.readFileSync(path.join(root,'assets',name)).toString('base64');
  return "url('data:font/woff2;base64,"+data+"')";
});
const safe=source=>source.replace(/<\/script/gi,'<\\/script');
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const imports={imports:{
  three:'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'three/addons/':'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/'
}};
const html=[
  '<!doctype html>','<html lang="vi"><head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<meta name="theme-color" content="#060c20">',
  '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Ctext y=%2726%27 font-size=%2728%27 fill=%27gold%27%3E✦%3C/text%3E%3C/svg%3E">',
  '<title>Đại tiệc điện ảnh 3D · Chào năm mới 2027</title>',
  '<style>'+css+'</style>',
  '<script type="importmap">'+json(imports)+'</script>',
  '</head><body><audio id="theme-song" src="./assets/tet-dong-day.mp3" autoplay loop preload="auto"></audio>',
  '<canvas id="sky" aria-hidden="true"></canvas>',
  '<div class="shade" aria-hidden="true"></div><div id="root"></div>',
  '<script>window.PARTY_ASSETS='+json(assets)+';</script>',
  '<script>'+safe(ui)+'</script>',
  '<script type="module">'+safe(scene)+'</script>',
  '<script type="application/json" id="noto-font-license">'+json(read('assets/NOTO-LICENSE.txt'))+'</script>',
  '<!-- HDRI Night Bridge, Sergej Majboroda, Poly Haven, CC0. https://polyhaven.com/a/night_bridge -->',
  '</body></html>'
].join('\n');
write('ui.js',ui);
write('index.html',html);
