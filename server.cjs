const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=__dirname;
const port=Number(process.env.PORT)||8000;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.hdr':'application/octet-stream'};
http.createServer((req,res)=>{
  let name;
  try {name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
  catch {res.writeHead(400).end();return;}
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404).end('Không tìm thấy file');return;}
    const ct=mime[path.extname(file)]||'application/octet-stream';
    const range=req.headers.range;
    if(range&&ct.startsWith('audio/')) {
      const m=/bytes=(\d*)-(\d*)/.exec(range);
      const start=m&&m[1]?parseInt(m[1],10):0;
      const end=m&&m[2]?Math.min(data.length-1,parseInt(m[2],10)):data.length-1;
      if(start<=end&&start<data.length) {
        res.writeHead(206,{'Content-Type':ct,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1});
        res.end(data.subarray(start,end+1));return;
      }
    }
    res.writeHead(200,{'Content-Type':ct,'Accept-Ranges':'bytes','Content-Length':data.length});
    res.end(data);
  });
}).listen(port,'0.0.0.0',()=>console.log('Mở http://localhost:'+port));
