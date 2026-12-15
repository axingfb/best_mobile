import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
const root=await realpath(fileURLToPath(new URL('.',import.meta.url)));
const port=Number(process.argv[2]||4173);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.png':'image/png','.txt':'text/plain; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
    const requirements=path==='/REQUIREMENTS.md';
    const resource=/^\/(assets|styles|src|screenshots)\//.test(path) && !/\.md$/i.test(path);
    if(!(path==='/'||path==='/index.html'||requirements||resource)){res.writeHead(404).end();return;}
    const requestPath=path==='/'||path==='/screenshots/' ? path+'index.html' : path;
    const file=resolve(root,'.'+requestPath);
    // Reject encoded traversal and symlink aliases before serving project files.
    if(!file.startsWith(root+sep)||file!==root+requestPath.replaceAll('/',sep)||file!==await realpath(file)||!(await stat(file)).isFile()){
      res.writeHead(404).end();return;
    }
    const body=await readFile(file);
    res.setHeader('Cache-Control','no-cache');
    res.setHeader('X-Content-Type-Options','nosniff');
    if(requirements){
      const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
      res.setHeader('ETag',etag);
      if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
    }
    const type=requirements?'text/markdown; charset=utf-8':mime[extname(file)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':body.length});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404).end();}
});
server.on('error',err=>{console.error(err.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('S Bet preview at http://127.0.0.1:'+port+'/'));
