(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const fmt = (v, digits=6) => {
    if (v == null || !Number.isFinite(v)) return '—';
    if (Number.isSafeInteger(v)) return v.toLocaleString('en-US');
    return Number(v.toPrecision(digits)).toString();
  };
  const pct = v => v == null ? '—' : fmt(v,5) + '%';
  const axes = ['I','J','K'];
  const defaults = [
    {n0:101,n1:101,n2:38,m0:1,m1:1,m2:1,l0:false,l1:false,l2:false,target:1100000,current:370000,d:3,mode:0},
    {velocity:30,length:1,nu:0.000015,yPlus:1,count:20,growth:1.18,cf:''},
    {c0:10000,c1:40000,c2:160000,v0:0.96178,v1:0.96854,v2:0.97050,d:2},
    {file:0,xc:0,yc:1,window:20}
  ];
  const state = defaults.map(item => ({...item}));
  const example = () => ({headers:['Iteration','Pressure (Pa)'], skipped:0, rows:Array.from({length:150}, (_,i)=>
    [i+1,Number((101325+300*Math.exp(-i/31)*Math.cos(i/6)).toFixed(4))])});
  let tables=[example()], importId=0;
  let active=0, english=/^en/i.test(navigator.language), report=null;
  const t = (cn,en) => english ? en : cn;
  const names = () => [t('网格规划','Mesh planning'),t('边界层','Wall layers'),t('网格收敛','Convergence'),t('监测数据','Monitors')];
  const icons = [
    'M12 2 22 7.5V17L12 22 2 17V7.5ZM2 7.5 12 13 22 7.5M12 13V22M7 5 17 10V19M17 5 7 10V19',
    'M2 8 12 3 22 8 12 13ZM2 12 12 17 22 12M2 16 12 21 22 16',
    'M3 3V21H22M6 6 12 14 17 16 22 16M6 18H22',
    'M2 12H6L9 4 13 20 16 9 18 12H22'
  ];
  function draw() {
    document.documentElement.lang=english?'en':'zh-CN';
    $('lang').textContent=t('English','简体中文');
    $('excel').textContent=t('导出 Excel','Export Excel');
    $('print').textContent=t('打印 / PDF','Print / PDF');
    $('reset').textContent=t('↺  恢复示例','↺  Reset example');
    $('inputsLabel').textContent=t('输入参数','Inputs');
    $('resultsLabel').textContent=t('计算结果','Results');
    $('svg').textContent=t('下载图表 ↓','Save SVG ↓');
    $('methodTitle').textContent=t('计算方法与使用限制','Method and limitations');
    $('privacy').textContent=t('本地运算 · 数据仅保留在当前页面，关闭后清除','Local calculations · Inputs are cleared when you close the page');
    $('nav').innerHTML=names().map((n,i)=>`<button aria-current="${active===i}" data-index="${i}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[i]}"/></svg>${n}</button>`).join('');
    $('title').textContent=[t('按目标单元数调整节点','Plan a mesh by cell count'),t('估算首层高度','Estimate first-layer height'),t('三网格收敛分析','Three-grid convergence study'),t('查看求解器监测曲线','Inspect monitor histories')][active];
    $('lead').textContent=[
      t('给定一个结构化六面体块，计算各方向的建议节点数。','Find node counts for a single structured hexahedral block.'),
      t('根据目标 y⁺ 估算离壁距离，并计算等比增长的棱柱层厚度。','Estimate wall spacing from a target y⁺ and size a geometric layer stack.'),
      t('按粗、中、细的顺序输入同一物理量，计算观察阶数和网格收敛指数。','Enter the same quantity on coarse, medium and fine grids to estimate order and GCI.'),
      t('读取本地数值表，比较各文件末段的变化范围与均值。','Plot local numeric tables and compare their final sampling windows.')
    ][active];
    $('type').textContent=[t('结构化网格','Structured'),t('国际单位制','SI units'),'GCI · Fₛ = 1.25','CSV / TSV / OUT'][active];
    $('method').textContent=[
      t('每个方向的区间数等于节点数减 1。未锁定方向先按 (目标单元数 / 当前单元数) 的 1/d 次幂等比例调整区间数，d 为自由方向数。再搜索附近满足整倍数约束的组合，同时考虑总量偏差和各方向的比例偏差。结果为局部折中。多块网格请用总量估算作初值，按共边约束逐块复核，最后检查预网格与质量。','Intervals equal nodes minus one. Free directions are scaled by (target / current)^(1/d), where d is the number of free axes. A local search balances relative cell error and directional distortion subject to integer multiples. For multiple blocks use the ratio as a first estimate, enforce shared edges and inspect pre-mesh counts and quality.'),
      t('默认采用光滑、不可压、零压梯度湍流平板局部估算 Cƒ = 0.0592 Reₓ⁻⁰·²。摩擦速度 uτ = U√(Cƒ/2)，求解点离壁距离 y = y⁺ν/uτ。若单元中心在半高处，首层厚度为 2y。CFX 的标准 Yplus 用首节点距离 y；表中层厚和总厚度按单元中心在半高处计算。弯道、粗糙壁或分离区请提供局部 Cƒ，并在求解后检查实际 y⁺。','Default local smooth, incompressible, zero-pressure-gradient turbulent plate estimate Cƒ = 0.0592 Reₓ⁻⁰·². uτ = U√(Cƒ/2), y = y⁺ν/uτ. CFX standard Yplus uses the first off-wall node at y. Layer heights assume a cell centre at half-height, giving 2y. Provide local Cƒ for other flows and verify actual y⁺ after solving.'),
      t('假设同一计算域内进行系统加密，特征尺寸 h ∝ N^(−1/d)，细网格为 1。对单项幂律模型求正阶 p，用 Richardson 外推及 1.25 的安全系数估计 GCI。先控制时间、迭代和采样误差。渐近比接近 1 不能单独证明网格无关。默认值来自 NASA Glenn 的压力恢复算例，单元数为复现加密比而设。','Assumes systematic refinement on a fixed domain, h ∝ N^(−1/d), finest grid numbered 1. A positive order is fitted to a one-term power law, then Richardson extrapolation and a 1.25 safety factor give GCI. Control time, sampling and iteration errors. A ratio near 1 alone does not demonstrate independence. The NASA Glenn pressure-recovery example uses illustrative counts reproducing the spacing ratios.'),
      t('每个文件只读一张表。支持 UTF-8、点号小数的纯数值表，以及含单个 [Data] 区的 CFX CSV 和常见 Fluent 报告文件。每批最多 8 个文件，共 8 MiB。每表最多 10 万行、256 列。横轴按原始行序连接。摘要使用末窗内有效行，不代表已收敛。批量结果请核对各表的列名、物理含义和单位。','One UTF-8 numeric table per file, decimal point, including single-section CFX [Data] CSV and common Fluent report files. Up to 8 files, 8 MiB total, 100,000 rows and 256 columns per table. Line order follows file order. Tail statistics alone cannot establish convergence. Check column meanings and units across files.')
    ][active];
    fields(); recalc();
  }
  const s=()=>state[active];
  const field=(key,label,placeholder='')=>`<label>${esc(label)}<input type="number" step="any" id="${key}" value="${esc(s()[key])}" placeholder="${esc(placeholder)}"></label>`;
  const cell=(key,label)=>`<input type="number" step="any" id="${key}" aria-label="${esc(label)}" value="${esc(s()[key])}">`;
  const select=(key,label,items,start=0)=>`<label>${label}<select id="${key}">${items.map((name,i)=>`<option value="${i+start}" ${Number(s()[key])===i+start?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
  const row=(...els)=>`<div class="row">${els.join('')}</div>`;
  const hint=text=>`<p class="hint">${esc(text)}</p>`;
  const dims=()=>select('d',t('加密方向数','Refined directions'),['1D','2D','3D'],1);
  function fields(){
    let content='';
    if(active===0){
      const nodes=t('原节点数','Nodes'), multiple=t('区间倍数','Multiple'), lock=t('锁定','Lock');
      content=row(select('mode',t('已知条件','Available inputs'),[t('三个方向的节点数','Node counts by axis'),t('只有总单元数','Total cell count only')]));
      if(+s().mode===0){
        content+=`<div class="axis head"><span></span><span>${nodes}</span><span>${multiple}</span><span>${lock}</span></div>`+
          axes.map((a,i)=>`<div class="axis"><b>${a}</b>${cell('n'+i,a+' '+nodes)}${cell('m'+i,a+' '+multiple)}<input type="checkbox" id="l${i}" aria-label="${lock+' '+a}" ${s()['l'+i]?'checked':''}></div>`).join('')+
          hint(t('节点含两端。区间倍数填 2 时，建议节点数为奇数。锁定后该方向保持原值。','Nodes include both ends. Multiples of 2 give odd node counts. Lock an axis to preserve its spacing count.'));
      }else content+=row(field('current',t('当前单元数','Current cells')),dims());
      content+=`<div class="separate">${field('target',t('目标单元数','Target cells'))}</div><div class="equation" id="live"></div>`;
    }else if(active===1){
      content=row(field('velocity',t('来流速度 U (m/s)','Velocity U (m/s)')),field('length',t('流向距离 x (m)','Distance x (m)')))+
        row(field('nu',t('运动黏度 ν (m²/s)','Kinematic ν (m²/s)')),field('yPlus',t('目标 y⁺','Target y⁺')))+
        row(field('count',t('层数','Layer count')),field('growth',t('增长比','Growth ratio')))+
        field('cf',t('局部摩擦系数 Cƒ（选填）','Local Cƒ (optional)'),t('留空使用湍流平板估算','Auto · turbulent flat plate'))+
        hint(t('默认关系适用于光滑平板。输入自定义 Cƒ 时，流向距离只用于计算 Reₓ。','Smooth flat plate by default. With a custom Cƒ, distance only affects Reₓ.'));
    }else if(active===2){
      const cn=t('单元数','Cells'),v=t('物理量 φ','Scalar φ');
      content=row(dims())+`<div class="gridCase hint"><span>${t('网格','Grid')}</span><span>${cn}</span><span>${v}</span></div>`+
      [t('粗','Coarse'),t('中','Medium'),t('细','Fine')].map((name,i)=>`<div class="gridCase"><span>${name} · ${3-i}</span>${cell('c'+i,name+' '+cn)}${cell('v'+i,name+' '+v)}</div>`).join('')+
      hint(t('示例复现 NASA Glenn 算例的压力恢复系数及加密比。请按实际加密维数选择 2D 或 3D。','Example based on NASA Glenn pressure recovery. Use the actual number of refined dimensions.'));
    }else{
      const table=tables[+s().file];
      const list=table.headers;
      content=`<div class="pick"><label class="file" for="upload">${t('选择本地文件','Choose local files')}</label><input type="file" id="upload" accept=".csv,.tsv,.txt,.out,.dat" multiple><span class="hint">${t('支持多选 · 总计最多 8 MiB','Multi-select · 8 MiB total')}</span></div>`+
        row(select('file',t('当前文件','Selected file'),tables.map(tb=>tb.name||t('内置示例 · 合成数据','Example · synthetic data'))))+
        row(select('xc',t('横轴','X column'),[t('行号','Row index'),...list],-1),select('yc',t('纵轴','Y column'),list))+
        field('window',t('末段统计行数','Tail window (rows)'))+hint(t('Excel 会按当前纵轴列名汇总其他文件，列名缺失或重复时标记为不可比较。','Excel compares files by Y column name. Missing or duplicate matches are flagged.'));
    }
    $('fields').innerHTML=content;
  }
  function value(key){
    const n=Number(s()[key]);
    if(s()[key]===''||!Number.isFinite(n))throw Error(t('请补全输入并使用有限数值。','Complete all required numeric fields.'));
    return n;
  }
  const triple=key=>axes.map((_,i)=>value(key+i));
  const big=(k,v,k2,v2)=>`<div class="big"><div><small>${esc(k)}</small><strong>${esc(v)}</strong></div><div class="delta"><small>${esc(k2)}</small><strong>${esc(v2)}</strong></div></div>`;
  const metrics=arr=>`<div class="metrics">${arr.map(([key,val])=>`<div><small>${esc(key)}</small><b>${esc(val)}</b></div>`).join('')}</div>`;
  function mesh(){
    const target=value('target');
    if(+s().mode){
      const current=value('current'),d=value('d'),r=MeshCalc.ratio(current,target,d);
      $('live').textContent=`(${fmt(target)} / ${fmt(current)}) ^ (1/${d})`;
      return {html:big(t('区间缩放因子','Interval multiplier'),fmt(r,7)+' ×',t('总量倍率','Total ratio'),fmt(target/current)+' ×')+
        metrics([11,51,101].map(n=>[t('原 '+n+' 个节点',n+' nodes'),Math.max(1,Math.round((n-1)*r))+1])),
        caption:t('示例按原节点数 11、51、101 分别换算。','Examples convert 11, 51 and 101 nodes independently.'),
        notes:t('新节点数 ≈ round((原节点数 − 1) × 缩放因子) + 1。只对自由方向使用，无法由总量唯一反推出各方向节点数。','New nodes ≈ round((old nodes − 1) × factor) + 1. Apply on free axes only. Totals alone do not specify unique node counts.'),
        rows:[['Current cells',current],['Target cells',target],['Free directions',d],['Interval multiplier',r]]};
    }
    const nodes=triple('n'),m=triple('m'),locks=axes.map((_,i)=>s()['l'+i]);
    if(locks.every(Boolean))throw Error(t('请至少保留一个可调整方向。','Unlock at least one axis.'));
    if(locks.some((v,i)=>v&&(nodes[i]-1)%m[i]!==0))throw Error(t('已锁定方向的区间数须为所填倍数的整数倍。','Locked intervals must satisfy the requested multiples.'));
    const a=MeshCalc.plan(nodes,target,locks,m);
    $('live').textContent=t('当前单元数 ','Current cells  ')+nodes.map(n=>n-1).join(' × ')+' = '+fmt(a.current);
    return {html:big(t('调整后单元数','Planned cells'),fmt(a.actual),t('相对目标偏差','Target deviation'),(a.errorPct>0?'+':'')+pct(a.errorPct))+
      metrics(axes.map((ax,i)=>[ax+t(' 方向节点',' nodes'),nodes[i]+' → '+a.nodes[i]])),
      plot:Plots.block(a.intervals),
      caption:t('图中标注区间数，网格线已抽稀显示。','Labels show interval counts. Displayed grid lines are thinned.'),
      notes:t('自由方向区间缩放因子约为 ','Free-axis interval factor ≈ ')+fmt(a.scale)+' ×'+t('。取整后与目标相差 ',' · Absolute difference of ')+fmt(Math.abs(a.actual-target))+t(' 个单元。请在网格软件中复核质量。',' cells. Verify the mesh quality in your solver.'),
      warning: Math.abs(a.errorPct)>2?t('偏差超过 2%，可以尝试放宽倍数或解除锁定。','Deviation exceeds 2%. Consider relaxing multiples or locks.'):'',
      rows:[['Current cells',a.current],['Target cells',target],['Planned cells',a.actual],['Target deviation (%)',a.errorPct],['Free-axis factor',a.scale],...axes.flatMap((ax,i)=>[['Original nodes '+ax,nodes[i]],['Multiple '+ax,m[i]],['Locked '+ax,locks[i]?'Yes':'No'],['New nodes '+ax,a.nodes[i]],['Intervals '+ax,a.intervals[i]]])]};
  }
  function layers(){
    const input=Object.fromEntries(Object.keys(s()).map(k=>[k,k==='cf'&&s().cf===''?null:value(k)]));
    const a=Layers.calculate(input);
    const microns=n=>fmt(n*1e6,5)+' μm';
    const mm=n=>fmt(n*1e3,5)+' mm';
    if(!Number.isFinite(a.total*1e6))throw Error(t('厚度超出显示范围。','Layer height out of display range.'));
    return {html:big(t('首个求解点离壁距离','First point distance'),microns(a.center),t('首层单元厚度','First cell height'),microns(a.first))+
      metrics([[t('末层厚度','Last layer'),mm(a.last)],[t('总厚度','Stack height'),mm(a.total)],['Reₓ',fmt(a.re,5)],['Cƒ',fmt(a.cf,5)],['uτ',fmt(a.uTau,5)+' m/s'],[t('增长比','Growth'),input.growth]]),
      plot:Plots.layers(input.count,input.growth),caption:t('棱柱层示意 · 近壁细线可能合并显示','Layer schematic · Dense lines may merge'),
      notes:t('CFX 标准 Yplus 使用首节点距离。首层厚度和总厚度按首个单元中心位于半高处估算。','CFX standard Yplus uses the first node distance. Stack heights assume a first cell centred at half-height.'),
      warning:a.warnings.length?t('Reₓ 超出默认估算建议的 5×10⁵ 至 10⁷ 范围，建议输入局部 Cƒ。',a.warnings[0]):'',
      rows:[['Velocity (m/s)',input.velocity],['Length (m)',input.length],['Kinematic viscosity (m²/s)',input.nu],['Target y+',input.yPlus],['Count',input.count],['Growth',input.growth],['Cf source',input.cf==null?'Plate estimate':'User input'],['Re',a.re],['Cf',a.cf],['uTau (m/s)',a.uTau],['First point (m)',a.center],['First cell (m)',a.first],['Last cell (m)',a.last],['Total (m)',a.total]]};
  }
  function convergence(){
    const counts=triple('c'),v=triple('v'),d=value('d');
    if(!(counts[0]>0&&counts[0]<counts[1]&&counts[1]<counts[2]))throw Error(t('请按粗、中、细输入严格递增的正单元数。','Use positive cell counts in increasing order.'));
    const a=GCI.analyze(counts,v,d);
    const notes={
      ok:t('在单项幂律假设下得到正的观察阶数。还需检查迭代误差及网格加密方式。','Positive order under a power-law model. Check iteration errors and the refinement pattern.'),
      oscillatory:t('变化方向发生反转。请增加网格级数并核查解的稳定性。','Oscillatory sequence. Add more levels and inspect solution stability.'),
      degenerate:t('数值差异过小或超出计算范围，无法可靠估计阶数。','Differences are too small or out of range for a reliable order.'),
      nonconvergent:t('当前数据无法拟合正阶收敛模型，请核对各级网格和物理量。','No positive order fits. Check grid levels and scalar values.')
    };
    const w=[];
    if(Math.min(a.r21,a.r32)<1.1)w.push(t('存在小于 1.1 的加密比，结果对噪声敏感。','A refinement ratio is below 1.1. Results may be noise-sensitive.'));
    if(a.status==='ok'&&(a.gciFinePct==null||a.gciMediumPct==null))w.push(t('参考值过小，部分相对指标不可用。','Relative metrics unavailable near a zero reference.'));
    return {html:big(t('细网格 GCI','Fine-grid GCI'),pct(a.gciFinePct),t('外推值','Extrapolated'),fmt(a.extrapolated,8))+
      metrics([['r₂₁ / r₃₂',fmt(a.r21,4)+' / '+fmt(a.r32,4)],[t('观察阶数 p','Order p'),fmt(a.p)],[t('中网格 GCI','Medium GCI'),pct(a.gciMediumPct)]]),
      plot:Plots.line(counts,v,t('单元数','Cells'),'φ'),caption:t('渐近比 ','Asymptotic ratio ')+fmt(a.asymptoticRatio),
      notes:notes[a.status],warning:w.join(' '),
      rows:[['Dimensions',d],...counts.flatMap((n,i)=>[['N'+(3-i),n],['φ'+(3-i),v[i]]]),...Object.entries(a)]};
  }
  function monitor(){
    const curr=tables[value('file')],x=value('xc'),y=value('yc'),n=value('window');
    const a=HistoryTable.describe(curr.rows,y,n),label=curr.headers[y];
    const tab=[['File','Y','Rows','Skipped','Tail N','Min','Mean','Max','Last','Status']];
    for(const item of tables){
      const id=item.headers.indexOf(label);
      const prefix=[item.name||'Synthetic',label,item.rows.length,item.skipped];
      if(id<0||id!==item.headers.lastIndexOf(label)) tab.push([...prefix,null,null,null,null,null,'Missing or ambiguous column']);
      else {
        const z=HistoryTable.describe(item.rows,id,n);
        tab.push([...prefix,z.count,z.min,z.mean,z.max,z.last,'OK']);
      }
    }
    const xs=curr.rows.map((r,i)=>x===-1?i+1:r[x]),ys=curr.rows.map(r=>r[y]);
    const xl=x===-1?t('行号','Index'):curr.headers[x];
    return {html:big(t('末段均值','Tail mean'),fmt(a.mean,9),t('最新值','Last value'),fmt(a.last,9))+
      metrics([[t('最小值','Minimum'),fmt(a.min,8)],[t('最大值','Maximum'),fmt(a.max,8)],[t('末段 / 总行数','Window / total'),a.count+' / '+curr.rows.length]]),
      plot:Plots.line(xs,ys,xl,label),caption:t('全表曲线 · 统计范围为末 ','Full history · Statistics use the last ')+a.count+t(' 行',' rows'),
      notes:t('已载入 ','Loaded ')+tables.length+t(' 张表。Excel 包含批量摘要和当前表的两列绘图数据。',' table(s). Excel includes a batch summary and the selected plot data.'),
      warning:curr.skipped?t('当前表跳过了 ','Skipped ')+curr.skipped+t(' 行不完整或非数值记录，请核对原始文件。',' incomplete or nonnumeric rows. Check the original file.'):'',
      rows:[['Source',curr.name||'Synthetic'],['X',xl],['Y',label],['Tail N',a.count],['Tail mean',a.mean],['Last',a.last],['Tail min',a.min],['Tail max',a.max]],
      sheets:[{name:'Batch',rows:tab},{name:'Series',rows:[[xl,label],...xs.map((v,i)=>[v,ys[i]])]}]};
  }
  function recalc(failure=null){
    report=null;
    $('message').textContent='';
    if($('live'))$('live').textContent='';
    try{
      if(failure)throw failure;
      const a=[mesh,layers,convergence,monitor][active]();
      $('readout').innerHTML=a.html;
      $('plot').innerHTML=a.plot||'';
      $('caption').textContent=a.caption;
      $('notes').innerHTML=esc(a.notes)+(a.warning?`<div class="notice">${esc(a.warning)}</div>`:'');
      report=a;
    }catch(err){
      const message=english||/[\u4e00-\u9fff]/.test(err.message)?err.message:'请检查数值、单位和输入范围。'+err.message;
      $('readout').innerHTML=`<div class="error" role="alert">${esc(message)}</div>`;
      $('plot').innerHTML='';
      $('notes').innerHTML='';
      $('caption').textContent='';
    }
    $('excel').disabled=$('print').disabled=!report;
    $('svg').disabled=!report?.plot;
    $('svg').hidden=!report?.plot;
  }
  function changeTable(){
    const table=tables[+s().file];
    s().xc=table.headers.length===1?-1:0;
    s().yc=table.headers.length===1?0:1;
  }
  $('fields').addEventListener('input',event=>{
    const el=event.target;
    if(!Object.hasOwn(s(),el.id))return;
    s()[el.id]=el.type==='checkbox'?el.checked:el.value;
    if(el.id==='file')changeTable();
    if(el.id==='mode'||el.id==='file'){ fields(); $(el.id).focus(); }
    recalc();
  });
  $('fields').addEventListener('change',async event=>{
    if(event.target.id!=='upload')return;
    const files=Array.from(event.target.files);
    if(!files.length)return;
    const id=++importId;
    try{
      if(files.length>8||files.reduce((sum,f)=>sum+f.size,0)>8*1024*1024)throw Error(t('每批最多 8 个文件、合计 8 MiB。','Limit 8 files and 8 MiB total.'));
      const parsed=[];
      for(const f of files){
        try{parsed.push({...HistoryTable.parse(await f.text()),name:f.name});}
        catch(e){throw Error(f.name+' · '+e.message);}
      }
      if(importId!==id||active!==3)return;
      tables=parsed; s().file=0; changeTable(); fields(); recalc();
    }catch(e){
      if(importId!==id||active!==3)return;
      event.target.value='';
      $('message').textContent=t('未导入，仍显示此前数据。','Import failed. Previous data retained. ')+e.message;
      $('message').setAttribute('role','alert');
    }
  });
  $('nav').onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    importId++; active=Number(btn.dataset.index); draw();
    $('nav').children[active].focus({preventScroll:true});
  };
  $('reset').onclick=()=>{importId++;state[active]={...defaults[active]};if(active===3)tables=[example()];draw();};
  $('lang').onclick=()=>{english=!english;draw();};
  function save(bytes,mime,ext){
    const url=URL.createObjectURL(new Blob([bytes],{type:mime}));
    const link=document.createElement('a');
    link.href=url;link.download='CFD-'+['mesh','layers','gci','monitors'][active]+'.'+ext;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('print').onclick=()=>window.print();
  $('svg').onclick=()=>save(report.plot,'image/svg+xml;charset=utf-8','svg');
  $('excel').onclick=()=>{
    try{
      const rows=[['CFD Mesh Toolkit 0.1.0',names()[active]],...report.rows,['Notes',report.notes],['Warning',report.warning||''],['Method',$('method').textContent]];
      save(Workbook.write([{name:'Summary',rows},...(report.sheets||[])]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx');
    }catch(e){$('message').textContent=t('导出失败。','Export failed. ')+e.message;}
  };
  draw();
})();
