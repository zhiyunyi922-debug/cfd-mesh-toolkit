'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const build=require('../build.js');
const html=build();

// Exercise the complete bundle against a small DOM adapter. This covers
// event wiring, output and downloads without a browser layout engine.
function launch(language='zh-CN'){
  const downloads=[];
  const elements={};
  const register=(id,container)=>{
    elements[id]={id,container,innerHTML:'',textContent:'',children:[],listeners:{},
      addEventListener(name,fn){this.listeners[name]=fn;},setAttribute(){},focus(){}};
  };
  for(const [,id] of html.split('<script>')[0].matchAll(/\bid="([-\w]+)"/g))register(id,'page');
  for(const id of ['nav','fields']){
    const el=elements[id];
    Object.defineProperty(el,'innerHTML',{set(markup){
      this.html=markup;
      for(const [name,field] of Object.entries(elements))if(field.container===id)delete elements[name];
      for(const [,name] of markup.matchAll(/\bid="([-\w]+)"/g))register(name,id);
      this.children=Array.from(markup.matchAll(/<button /g),()=>({focus(){}}));
    },get(){return this.html;}});
  }
  const document={documentElement:{},getElementById:id=>elements[id],body:{append(){}},
    createElement:()=>({click(){},remove(){}})};
  const URL={createObjectURL(blob){downloads.push(blob);return 'blob:result';},revokeObjectURL(){}};
  const context=vm.createContext({document,navigator:{language},URL,Blob,TextEncoder,setTimeout(){}});
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(script,context);
  function tab(index){elements.nav.onclick({target:{closest:()=>({dataset:{index}})}});}
  function input(id,value){
    assert.ok(elements[id],id);
    elements.fields.listeners.input({target:{id,value:String(value),type:typeof value==='boolean'?'checkbox':'number',checked:value}});
  }
  return {e:elements,downloads,tab,input};
}

test('build is self-contained and repeatable',()=>{
  assert.equal(build(),html);
  assert.doesNotMatch(html,/<script src=|<link rel="stylesheet"|\bfetch\(|XMLHttpRequest/);
  assert.match(html,/MIT License/);
  assert.equal([...html.matchAll(/<script>/g)].length,7);
});
test('English and Chinese controls, invalidation and recovery',()=>{
  const {e,input,tab}=launch();
  assert.match(e.readout.innerHTML,/1,099,008/);
  assert.match(e.plot.innerHTML,/<svg/);
  input('l2',true);
  assert.match(e.readout.innerHTML,/1,100,972/);
  input('l1',true); input('l0',true);
  assert.equal(e.excel.disabled,true);
  assert.equal(e.plot.innerHTML,'');
  assert.doesNotMatch(e.readout.innerHTML,/1,100,972/);
  e.reset.onclick();
  input('mode',1);
  assert.match(e.readout.innerHTML,/1.437905/);
  assert.equal(e.svg.disabled,true);
  input('d',2);
  assert.match(e.readout.innerHTML,/1.724231/);
  input('target','');
  assert.equal(e.print.disabled,true);
  tab(1);
  for(const [key,val] of Object.entries({velocity:10,nu:1e-5,cf:0.005,count:3,growth:1.5}))input(key,val);
  assert.match(e.readout.innerHTML,/20 μm/);
  assert.match(e.readout.innerHTML,/0.19 mm/);
  tab(2);
  assert.match(e.readout.innerHTML,/0.10308%/);
  input('v2',0.965);
  assert.match(e.notes.innerHTML,/反转/);
  assert.doesNotMatch(e.readout.innerHTML,/0.10308%/);
  e.lang.onclick();
  assert.match(e.notes.innerHTML,/Oscillatory/);
  e.reset.onclick();
  assert.match(e.readout.innerHTML,/0.10308%/);
});
test('bundled XLSX and SVG exports run for every view',async()=>{
  const {e,downloads,tab}=launch('en-US');
  for(let index=0;index<4;index++){
    tab(index);
    assert.equal(e.excel.disabled,false);
    e.excel.onclick(); e.svg.onclick();
    const svg=await downloads.pop().text();
    assert.match(svg,/^<svg[\s\S]*<\/svg>$/);
    const data=Buffer.from(await downloads.pop().arrayBuffer());
    assert.equal(data.readUInt32LE(),0x04034b50);
    assert.ok(data.includes(Buffer.from('Summary')));
  }
});
test('sample monitor files, batch comparison and invalid input',async()=>{
  const {e,input,tab,downloads}=launch();
  tab(3);
  const files=['monitor-a.csv','monitor-b.out'].map(name=>{
    const data=fs.readFileSync(path.join(__dirname,'..','examples',name));
    return {name,size:data.length,text:()=>data.toString()};
  });
  const upload=files=>e.fields.listeners.change({target:{id:'upload',files}});
  await upload(files);input('window',3);
  assert.match(e.readout.innerHTML,/101,329/);
  input('file',1);assert.match(e.readout.innerHTML,/101,325/);
  e.excel.onclick();
  const text=await downloads.pop().text();
  for(const target of ['Batch','Series','monitor-a.csv','monitor-b.out','101329','101325'])assert.ok(text.includes(target));
  await upload([{name:'empty.csv',size:0,text:()=>''}]);
  assert.match(e.message.textContent,/未导入/);
  assert.match(e.readout.innerHTML,/101,325/);
});
