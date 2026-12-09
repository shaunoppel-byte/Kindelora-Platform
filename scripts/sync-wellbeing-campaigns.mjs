import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const source=readFileSync('wellbeing-start.html','utf8');
for(const channel of ['tiktok','facebook','instagram','whatsapp']){
 const dir='discover/'+channel;mkdirSync(dir,{recursive:true});
 writeFileSync('discover-'+channel+'.html',source.replace('<title>','<link rel="canonical" href="https://kindelora.pages.dev/wellbeing-start"><title>'));
 writeFileSync(dir+'/index.html',source.replace('<title>','<link rel="canonical" href="https://kindelora.pages.dev/wellbeing-start"><title>'));
}
