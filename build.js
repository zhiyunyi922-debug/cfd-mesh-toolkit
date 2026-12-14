'use strict';
// Produce an offline file from the exact same source the development page uses.
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname,p),'utf8').replace(/\r\n/g,'\n');
const replace = (source,regex,tag)=>source.replace(regex,(_,file)=>{
  const text=read(file);
  if(text.toLowerCase().includes('</'+tag))throw new Error('Unsafe closing tag in '+file);
  return '<'+tag+'>\n'+text+'\n</'+tag+'>';
});
function build(){
  const css=replace(read('index.html'),/<link rel="stylesheet" href="(src\/[a-z]+\.css)">/g,'style');
  return replace(css,/<script src="(src\/[a-z]+\.js)"><\/script>/g,'script')
    .replace('</head>', '<!--\n'+read('LICENSE')+'\n-->\n</head>');
}
if(require.main===module){
  fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
  fs.writeFileSync(path.join(__dirname,'dist','CFD-Mesh-Toolkit.html'),build());
}
module.exports=build;
