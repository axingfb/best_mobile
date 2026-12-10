import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const port=Number(process.argv[2]||4173);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.png':'image/png','.txt':'text/plain; charset=utf-8','.jpg':'image/jpeg','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
    if(!(path==='/'||path==='/index.html'||/^\/(assets|styles|src|screenshots)\//.test(path))){res.writeHead(404).end();return;}
    const requestPath=path==='/'||path==='/screenshots/' ? path+'index.html' : path;
    const file=resolve(root,'.'+requestPath);
    if(!file.startsWith(resolve(root)+sep)||!(await stat(file)).isFile()){res.writeHead(404).end();return;}
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404).end();}
});
server.on('error',err=>{console.error(err.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('S Bet preview at http://127.0.0.1:'+port+'/'));
