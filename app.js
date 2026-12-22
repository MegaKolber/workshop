'use strict';
const $=id=>document.getElementById(id);
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const MM_PER_PX=25.4/24;
const profileTool=s=>s?.tool==='rect'||s?.tool==='ellipse';
const units={in:25.4,ft:304.8,cm:10,mm:1,m:1000};
const KEY='workshop.projects.v1';
const shapes=['box','cylinder','sphere','plane'], tools=['pen','line','rect','ellipse'];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const finite=(n,f=0)=>typeof n==='number'&&Number.isFinite(n)?n:f;
const str=(s,max=4000)=>typeof s==='string'?s.slice(0,max):'';
const arr=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
const color=(c,d)=>/^#[0-9a-f]{6}$/i.test(c)?c:d;
const part=(shape,name,w,h,d,x=0,y=h/2,z=0,c='#57aead')=>({id:uid(),shape,name,w,h,d,x,y,z,rx:0,ry:0,rz:0,color:c,note:'',link:''});
const step=(name='')=>({id:uid(),name,test:'',fallback:'',dep:'',done:false});
const blank=(name='Untitled invention')=>({id:uid(),name,unit:'in',notes:'',parts:[],steps:[],strokes:[],sketchPlane:'front'});
function clean(raw){
 if(!raw||typeof raw!=='object'||typeof raw.name!=='string'||!Array.isArray(raw.parts)||!Array.isArray(raw.steps)||!Array.isArray(raw.strokes))throw Error('Not a Workshop project.');
 const p=blank(str(raw.name,100)||'Untitled invention');p.unit=Object.hasOwn(units,raw.unit)?raw.unit:'in';p.notes=str(raw.notes);
 const ids=new Map(), sids=new Map(), strokeIds=new Map(), coord=n=>clamp(finite(n),-1e6,1e6);
 p.parts=arr(raw.parts,250).filter(a=>a&&shapes.includes(a.shape)).map(a=>{
  const b=part(a.shape,str(a.name,100)||a.shape,...['w','h','d'].map(k=>clamp(finite(a[k],25.4),.1,1e6)));
  for(const k of ['x','y','z','rx','ry','rz'])b[k]=coord(a[k]);
  b.color=color(a.color,b.color);b.note=str(a.note);b.link=a.link;b.profile=a.profile;b.support=a.support;b.cylinderAxis=a.cylinderAxis==='z'?'z':'y';
  ids.set(a.id,b.id);return b;
 });
 p.parts.forEach(a=>{a.link=ids.get(a.link)||'';a.support=ids.get(a.support)||'';});
 const supports=new Map(p.parts.map(a=>[a.id,a.support]));
 for(const a of p.parts){
  const seen=new Set([a.id]);let b=a.support;
  while(b){if(seen.has(b)){a.support='';break;}seen.add(b);b=supports.get(b);}
 }
 p.steps=arr(raw.steps,150).filter(a=>a&&typeof a==='object').map(a=>{
  const b=step(str(a.name,180)); b.test=str(a.test);b.fallback=str(a.fallback);b.dep=a.dep;b.done=a.done===true;sids.set(a.id,b.id);return b;
 });
 p.steps.forEach(a=>a.dep=sids.get(a.dep)||'');
 p.steps.forEach(a=>{if(cyclic(p.steps,a.id,a.dep))a.dep='';});
 p.strokes=arr(raw.strokes,4000).filter(a=>a&&tools.includes(a.tool)).map(a=>{
  const s={id:uid(),tool:a.tool,color:color(a.color,'#8ce2d9'),points:arr(a.points,10000).filter(v=>Array.isArray(v)).map(v=>[coord(v[0]),coord(v[1]),clamp(finite(v[2],.5),0,1)])};
  if(typeof a.id==='string'&&profileTool(s)&&s.points.length>1)strokeIds.set(a.id,s.id);
  return s;
 }).filter(a=>a.points.length);
 p.parts.forEach(a=>a.profile=strokeIds.get(a.profile)||'');
 if(raw.sketchPlane!=='front'){
  // Older projects drew linked parts from above. Keep saved models unchanged;
  // only transition each linked outline to its front elevation.
  const linked=new Map(p.parts.filter(a=>a.profile).map(a=>[a.profile,a]));
  p.strokes=p.strokes.map(s=>{
   const a=linked.get(s.id);return a?frontOutline({...s,tool:'rect'},a):s;
  });
 }
 return p;
}
function cyclic(steps,id,dep){
 const seen=new Set([id]);while(dep){if(seen.has(dep))return true;seen.add(dep);dep=steps.find(a=>a.id===dep)?.dep;}return false;
}
let db={active:'',projects:[]};
try{
 const saved=JSON.parse(localStorage.getItem(KEY));
 if(saved?.projects?.length){db.projects=arr(saved.projects,500).map(raw=>{const p=clean(raw);p.id=raw.id||p.id;return p;});db.active=saved.active;}
}catch{ /* A bad or disabled store must not prevent editing. */ }
if(!db.projects.length)db.projects=[blank()];
let p=db.projects.find(a=>a.id===db.active)||db.projects[0];
let pane='sketch', selected='', selectedProfile='', moreProfiles=new Set(), modelMore=new Set(), guides={}, undoStack=[], modelMode='move', tool='pen', stroke=null, gesture=null, points=new Map();
let v2={x:0,y:0,z:1}, camera={yaw:-.66,pitch:.5,zoom:1,cx:0,cy:0,cz:0}, sceneDrag=null, facesOnScreen=[];
function message(s){$('status').textContent=s;}
function save(note='Saved on this device'){
 db.active=p.id;
 try{localStorage.setItem(KEY,JSON.stringify(db));message(note);return true;}
 catch{message('Not saved. Export JSON to keep your work.');return false;}
}
function element(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function opts(select,values,value){
 select.replaceChildren(...values.map(([v,k])=>new Option(k,v)));select.value=value;
}
function labelled(root,key,input){const l=element('label',key);l.append(input);root.append(l);return input;}
function field(root,key,value,change,cfg={}){
 const el=element(cfg.area?'textarea':'input');
 if(!cfg.area)el.type=cfg.number?'number':cfg.color?'color':'text';
 if(cfg.number){el.step='any';if(cfg.min!==undefined)el.min=cfg.min;}
 if(!cfg.number&&!cfg.color)el.maxLength=cfg.area?4000:180;
 el.value=value;labelled(root,key,el);
 let recording=false; if(cfg.history)el.addEventListener('blur',()=>{recording=false;});
 el.addEventListener(cfg.number?'change':'input',()=>{
  if(cfg.history&&!recording){snapUndo();recording=true;updateUndo();}
  change(cfg.number?Number(el.value):el.value,el);
 });
 return el;
}
function paragraph(root,s,cls){root.append(element('p',s,cls));}
function heading(root,s){root.append(element('h2',s));}
function control(root,label,handler,cls='minor'){const b=element('button',label,cls);b.type='button';b.addEventListener('click',handler);root.append(b);return b;}
function selectField(root,label,choices,value,change){
 const el=element('select');opts(el,choices,value);labelled(root,label,el);el.addEventListener('change',()=>change(el.value));return el;
}
function refreshProject(){opts($('projects'),db.projects.map(a=>[a.id,a.name]),p.id);$('title').textContent=p.name;$('units').value=p.unit;}
function selectProject(a){
 p=a;selected=p.parts[0]?.id||'';selectedProfile='';moreProfiles.clear();modelMore.clear();guides={};undoStack=[];stroke=null;points.clear();gesture=null;
 fitSketch();fitModel();refreshProject();setPane('sketch');save();
}
function addProject(a){
 if(db.projects.length>=500){message('Project limit reached.');return;}
 db.projects.push(a);selectProject(a);
}
let nameAction='new';
function nameDialog(action){
 nameAction=action;$('nameLabel').textContent=action==='new'?'New project name':'Rename project';
 $('nameInput').value=action==='new'?'':p.name;$('nameDialog').showModal();$('nameInput').focus();$('nameInput').select();
}
$('nameCancel').onclick=()=>$('nameDialog').close();
$('nameForm').onsubmit=e=>{
 e.preventDefault();const name=$('nameInput').value.trim();if(!name)return;
 if(nameAction==='new')addProject(blank(name));else{p.name=name;refreshProject();save();}
 $('nameDialog').close();
};
$('new').onclick=()=>nameDialog('new');$('rename').onclick=()=>nameDialog('rename');
$('projects').onchange=()=>{const a=db.projects.find(b=>b.id===$('projects').value);if(a)selectProject(a);};
$('sample').onclick=()=>{
 const a=blank('Mini reflection viewer');a.notes='An illustrative build, not a finished design. Make a floating image visible before committing to an enclosure.';
 const screen=part('box','Display',150,12,105,0,6,0,'#5badb9');
 const panel=part('plane','Clear panel',142,105,2.5,0,51,0,'#8bd8cf');
 panel.rx=45;panel.link=screen.id;panel.note='Angle shown is a starting point. Verify with the actual display, panel, and viewing position.';
 const surround=part('box','Enclosure placeholder',150,24,8,0,12,57,'#ba9a72');
 surround.link=panel.id;a.parts=[screen,panel,surround];
 const one=step('Prove one floating reflection');one.test='From the intended viewing spot, can you see a floating image using one bright clip and a temporary clear panel?';one.fallback='Try a different panel angle or clip brightness, then block stray light.';
 const two=step('Mark the viewing opening');two.dep=one.id;two.test='Mark the edges on cardboard. The image should remain visible from the intended viewing spot.';two.fallback='Move the cardboard edges before committing to any cuts.';
 const three=step('Measure around the working setup');three.dep=two.id;three.test='Confirm the screen and panel fit inside the marked enclosure and can be removed.';three.fallback='Mock up access on cardboard before making a final panel.';
 a.steps=[one,two,three];
 const line=(a,b)=>({tool:'line',color:'#8ce2d9',points:[[...a,.5],[...b,.5]]});
 a.strokes=[{tool:'rect',color:'#8ce2d9',points:[[-100,64,.5],[100,80,.5]]},line([-58,-55],[56,60]),line([110,-2],[56,60]),line([0,50],[0,108])];addProject(a);
};
$('export').onclick=()=>{
 const blob=new Blob([JSON.stringify({schema:'workshop',version:1,project:p},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob);const a=element('a');a.href=url;a.download=(p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'workshop')+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Project exported as JSON.');
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const f=$('file').files[0];$('file').value='';if(!f)return;
 try{if(f.size>12e6)throw Error();const data=JSON.parse(await f.text());if(data?.schema!=='workshop'||data.version!==1)throw Error();addProject(clean(data.project));message('Imported as a separate project.');}
 catch{message('Could not import. Choose a Workshop V1 JSON file up to 12 MB.');}
};
function shapeCorners(shape){
 const b=profileBounds(shape),l=b.x-b.w/2,r=b.x+b.w/2,t=b.z-b.d/2,d=b.z+b.d/2;
 return [[l,t,r,d],[r,t,l,d],[r,d,l,t],[l,d,r,t]];
}
function resizeShape(s,corner,point){
 const [x,y,ax,ay]=corner;
 const limit=2;
 const nx=x<ax?Math.min(ax-limit,point[0]):Math.max(ax+limit,point[0]);
 const ny=y<ay?Math.min(ay-limit,point[1]):Math.max(ay+limit,point[1]);
 return {...s,points:[[ax,ay,.5],[nx,ny,.5]]};
}
function profileBounds(s){
 const [x1,y1]=s.points[0], [x2,y2]=s.points.at(-1);
 return {x:(x1+x2)/2,z:(y1+y2)/2,w:Math.abs(x2-x1),d:Math.abs(y2-y1)};
}
function getProfile(id){return id?p.strokes.find(s=>s.id===id&&profileTool(s)):undefined;}
// Canvas vertical coordinates grow downward; model Y grows up. Depth is independent.
function matchPartToSketch(a,s){
 const b=profileBounds(s);
 a.w=clamp(b.w*MM_PER_PX,.1,1e6);a.h=clamp(b.d*MM_PER_PX,.1,1e6);
 a.x=b.x*MM_PER_PX;a.y=-b.z*MM_PER_PX;
}
function frontOutline(s,a){
 const x=a.x/MM_PER_PX,v=-a.y/MM_PER_PX,w=a.w/MM_PER_PX,h=a.h/MM_PER_PX;
 return {...s,points:[[x-w/2,v-h/2,.5],[x+w/2,v+h/2,.5]]};
}
function matchSketchToPart(a){
 const s=getProfile(a.profile);if(!s)return;
 p.strokes=p.strokes.map(b=>b===s?frontOutline(s,a):b);
}
function linkTouching(candidates){
 for(const a of candidates){
  if(Math.abs(a.rx)>.001||Math.abs(a.rz)>.001){a.support='';continue;}
  const base=a.y-halfY(a);
  const overlap=(c,n,w,v)=>Math.abs(c-n)<(w+v)/2-.001;
  const below=p.parts.filter(b=>b!==a&&b.y<a.y&&Math.abs(b.rx)<.001&&Math.abs(b.rz)<.001&&
   overlap(a.x,b.x,a.w,b.w)&&overlap(a.z,b.z,a.d,b.d)&&
   Math.abs(base-(b.y+halfY(b)))<.02)
   .sort((b,c)=>c.w*c.d-b.w*b.d)[0];
  a.support=below?.id||'';
 }
}
function selectedParts(){
 return p.parts.filter(a=>a.id===selected||modelMore.has(a.id));
}
function selectParts(parts,primary=parts.at(-1)){
 selected=primary?.id||'';modelMore=new Set(parts.filter(a=>a!==primary).map(a=>a.id));
 const profiles=parts.map(a=>getProfile(a.profile)).filter(Boolean);
 pickProfiles(profiles);
}
function selectPart(a){selectParts(a?[a]:[]);}
function syncSketchSelection(){
 const profiles=picked(), linked=profiles.map(linkedPart).filter(Boolean);
 if(linked.length)selectParts(linked,linkedPart(getProfile(selectedProfile))||linked.at(-1));
}
$('modelAll').onclick=()=>{ $('modelMulti').checked=true;selectParts(p.parts,chosen()||p.parts[0]);renderInspector();paintModel(); };
$('modelMulti').onchange=()=>{if(!$('modelMulti').checked)selectPart(chosen());renderInspector();paintModel();};
function picked(){
 const ids=new Set([selectedProfile,...moreProfiles]);
 return p.strokes.filter(s=>ids.has(s.id)&&profileTool(s)&&s.points.length>1);
}
function pickProfiles(shapes){
 selectedProfile=shapes.at(-1)?.id||'';moreProfiles=new Set(shapes.slice(0,-1).map(s=>s.id));
}
$('pickAll').onclick=()=>{
 $('multiPick').checked=true;
 document.querySelector('[data-tool=select]').click();
 pickProfiles(p.strokes.filter(s=>profileTool(s)&&s.points.length>1));paintSketch();
};
$('clearPick').onclick=()=>{pickProfiles([]);paintSketch();};
$('multiPick').onchange=()=>{
 if($('multiPick').checked)document.querySelector('[data-tool=select]').click();
 else moreProfiles.clear();
 paintSketch();
};
function linkedPart(s){return s?.id?p.parts.find(a=>a.profile===s.id):undefined;}
function resizeOutline(s,width,height,anchor='center'){
 const b=profileBounds(s), v=anchor==='base'?b.z+b.d/2-height/2:b.z;
 return {...s,points:[[b.x-width/2,v-height/2,.5],[b.x+width/2,v+height/2,.5]]};
}
function setOutline(s,shape){
 p.strokes=p.strokes.map(a=>a.id===s.id?shape:a);
 const a=linkedPart(s);if(a)matchPartToSketch(a,shape);
}
function squareProfiles(axis){
 const list=picked();if(!list.length)return;
 snapUndo();
 for(const s of list){
  const b=profileBounds(s),size=axis==='w'?b.w:b.d;
  setOutline(s,resizeOutline(s,size,size,axis==='w'?'base':'center'));
 }
 settleStacks();linkTouching(p.parts.filter(a=>getProfile(a.profile)));save();paintSketch();
}
$('heightFromWidth').onclick=()=>squareProfiles('w');$('widthFromHeight').onclick=()=>squareProfiles('h');
function modelProfiles(){
 const profiles=picked().filter(s=>{const b=profileBounds(s);return b.w>=2&&b.d>=2;});
 if(!profiles.length)return;
 if(p.parts.length+profiles.filter(s=>!linkedPart(s)).length>250){message('Not enough room for the selected shapes.');return;}
 const added=[];
 if(profiles.some(s=>!linkedPart(s)))snapUndo();
 const depthMode=$('initialDepth').value;
 const items=profiles.map(s=>{
  let a=linkedPart(s);if(a)return a;
  const kind=s.tool==='rect'?'box':'cylinder', title=s.tool==='rect'?'Sketch box':'Sketch cylinder';
  let number=1;while(p.parts.some(b=>b.name===title+' '+number))number++;
  a=part(kind,title+' '+number,1,1,1,0,0,0,s.color);
  a.profile=s.id;a.cylinderAxis=kind==='cylinder'?'z':'y';matchPartToSketch(a,s);
  // Match centerlines in depth, not front faces. A wider base stays centered under a narrow tier.
  a.d=depthMode==='w'?a.w:depthMode==='h'?a.h:Math.abs(a.w-a.h)/Math.max(a.w,a.h)<.035?a.w:Math.max(2,Math.min(a.w,a.h)*.55);
  a.z=0;p.parts.push(a);added.push(a);return a;
 });
 if(added.length)linkTouching(p.parts.filter(a=>getProfile(a.profile)));
 save();selectParts(items,items[0]);if(items.length>1)$('modelMulti').checked=true;setPane('model');fitModel(items);
}
$('pullInto').onclick=modelProfiles;
function setPane(next){
 if(pane==='sketch'&&next==='model')syncSketchSelection();
 pane=next;document.querySelectorAll('.tabs button').forEach(a=>a.setAttribute('aria-pressed',String(a.dataset.pane===pane)));
 for(const k of ['sketch','model','build'])$(k).hidden=k!==pane;
 renderInspector();if(pane==='build')renderSteps();if(pane==='sketch')paintSketch();if(pane==='model')paintModel();
}
document.querySelectorAll('.tabs button').forEach(a=>a.onclick=()=>setPane(a.dataset.pane));
function renderInspector(){
 const root=$('inspector');root.replaceChildren();
 paragraph(root,pane==='model'?'PART INSPECTOR':'PROJECT NOTES','eyebrow');
 if(pane!=='model'){
  heading(root,pane==='build'?'Keep the open questions':'Give the sketch context');
  paragraph(root,pane==='build'?'Use notes for decisions, materials, or things you haven’t figured out.':'Capture what it’s for, what you know, and what you still need to find out.');
  field(root,'Notes',p.notes,v=>{p.notes=v;save();},{area:true});
  if(pane==='build'){const x=p.steps.filter(s=>s.done).length;paragraph(root,x+' of '+p.steps.length+' steps complete','hint');}
  return;
 }
 heading(root,'Parts & dimensions');
 if(!p.parts.length){paragraph(root,'Add a primitive above to start blocking out an idea.');return;}
 const a=p.parts.find(b=>b.id===selected);
 if(!a){paragraph(root,'Tap a part to inspect it, or select all parts.');return;}
 selectField(root,'Selected part',p.parts.map(b=>[b.id,b.name]),a.id,v=>{selectPart(p.parts.find(b=>b.id===v));renderInspector();paintModel();});
 const group=selectedParts();
 const linked=group.map(b=>getProfile(b.profile)).filter(Boolean);
 if(linked.length)control(root,linked.length>1?'Show linked outlines in Sketch':'Show front outline in Sketch',()=>{
  pickProfiles(linked);if(linked.length>1)$('multiPick').checked=true;
  setPane('sketch');document.querySelector('[data-tool=select]').click();
 });
 if(a.support)paragraph(root,'Stacked on '+(p.parts.find(b=>b.id===a.support)?.name||'a part')+'. Edit Y to detach.','hint');
 const name=field(root,'Name',a.name,v=>{a.name=v;save();},{history:true});name.onchange=()=>{a.name=a.name.trim()||a.shape;renderInspector();save();};
 const measurements=(label,keys,names,convert,isSize)=>{
  paragraph(root,label,'hint');const row=element('div',undefined,'dims');root.append(row);
  keys.forEach((k,i)=>field(row,names[i],+(a[k]/convert).toFixed(4),(v,el)=>{
   if(el.value===''){el.value=+(a[k]/convert).toFixed(4);return;}
   const n=clamp(finite(v*convert,a[k]),isSize ? .1 : -1e6,1e6);
   if(n===a[k])return;snapUndo();
   if(k==='h'&&getProfile(a.profile))adjustHeight(a,n);else {a[k]=n;if(k==='y'){a.support='';settleStacks();}}
   if(['w','h','x','y'].includes(k))matchSketchToPart(a);
   if(['w','h','d','rx','ry','rz'].includes(k))settleStacks();
   el.value=+(a[k]/convert).toFixed(4);save();paintModel();
  },{number:true,min:isSize?.1/convert:undefined}));
 };
 measurements('Size · '+p.unit,['w','h','d'],['Width','Height','Depth'],units[p.unit],true);
 measurements('Position · '+p.unit,['x','y','z'],['X','Y','Z'],units[p.unit],false);
 measurements('Rotation · degrees',['rx','ry','rz'],['X°','Y°','Z°'],1,false);
 field(root,'Color',a.color,v=>{a.color=v;save();paintModel();},{color:true,history:true});
 selectField(root,'Connect to',[['','No connection'],...p.parts.filter(b=>b.id!==a.id).map(b=>[b.id,b.name])],a.link,v=>{snapUndo();a.link=v;save();paintModel();});
 field(root,'Part notes',a.note,v=>{a.note=v;save();},{area:true,history:true});
 control(root,'Remove part',()=>{snapUndo();p.parts=p.parts.filter(b=>b.id!==a.id);for(const b of p.parts){if(b.link===a.id)b.link='';if(b.support===a.id)b.support='';}selectPart(p.parts[0]);save();renderInspector();paintModel();},'danger');
}
document.querySelectorAll('[data-shape]').forEach(b=>b.onclick=()=>{
 if(p.parts.length>=250){message('Part limit reached.');return;}
 const s=b.dataset.shape,n=p.parts.length;
 const a=part(s,s[0].toUpperCase()+s.slice(1)+' '+(n+1),50,50,s==='plane'?2:50,n?camera.cx+30:0,25,n?camera.cz+30:0,['#67b5ae','#86aad5','#c5aa77','#96adb7'][n%4]);
 snapUndo();p.parts.push(a);selectPart(a);save();renderInspector();fitModel(a);
});
$('units').onchange=()=>{p.unit=$('units').value;save();renderInspector();paintModel();};
function renderSteps(){
 const root=$('steps');root.replaceChildren();
 if(!p.steps.length){root.append(element('div','No build steps yet. Start with the smallest thing you can prove.','empty'));return;}
 for(const [i,a] of p.steps.entries()){
  const card=element('section',undefined,'step');card.dataset.done=a.done;root.append(card);
  paragraph(card,'STEP '+String(i+1).padStart(2,'0'),'eyebrow');
  const top=element('div',undefined,'step-top');card.append(top);
  const name=field(top,'Step',a.name,v=>{a.name=v;save();});
  name.onchange=()=>{for(const sel of root.querySelectorAll('.dependency'))for(const o of sel.options)if(o.value===a.id)o.textContent=a.name||'Untitled step';};
  const input=element('input');input.type='checkbox';input.checked=a.done;
  const l=element('label','Done','check');l.prepend(input);top.append(l);
  const parent=p.steps.find(b=>b.id===a.dep);
  if(parent&&!parent.done&&!a.done){input.disabled=true;paragraph(card,'Waiting on: '+(parent.name||'Untitled step'),'hint');}
  input.onchange=()=>{a.done=input.checked;save();renderSteps();renderInspector();};
  const select=selectField(card,'Depends on',[['','Nothing'],...p.steps.filter(b=>b.id!==a.id&&!cyclic(p.steps,a.id,b.id)).map(b=>[b.id,b.name||'Untitled step'])],a.dep,v=>{a.dep=v;save();renderSteps();renderInspector();});
  select.className='dependency';
  const grid=element('div',undefined,'stepgrid');card.append(grid);
  field(grid,'How will you know it works?',a.test,v=>{a.test=v;save();},{area:true});
  field(grid,'What will you try if it fails?',a.fallback,v=>{a.fallback=v;save();},{area:true});
  control(card,'Remove step',()=>{p.steps=p.steps.filter(b=>b.id!==a.id);for(const b of p.steps)if(b.dep===a.id)b.dep='';save();renderSteps();renderInspector();},'danger');
 }
}
$('addStep').onclick=()=>{if(p.steps.length>=150){message('Step limit reached.');return;}p.steps.push(step());save();renderSteps();renderInspector();$('steps').lastElementChild.querySelector('input').focus();};

function canvasFrame(id){
 const c=$(id), w=c.clientWidth,h=c.clientHeight;
 if(!w||!h)return null;
 const d=Math.min(devicePixelRatio||1,2);
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}
 const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return {g,w,h};
}
function path(g,points,close=false){
 if(!points.length)return;g.beginPath();g.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)g.lineTo(points[i][0],points[i][1]);if(close)g.closePath();
}
function mark(g,s){
 const a=s.points[0], b=s.points.at(-1);if(!a)return;
 g.strokeStyle=s.color;g.fillStyle=s.color;g.lineCap='round';g.lineJoin='round';g.lineWidth=2;
 if(s.tool==='rect'){g.strokeRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);return;}
 if(s.tool==='ellipse'){g.beginPath();g.ellipse((a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(.01,Math.abs(a[0]-b[0])/2),Math.max(.01,Math.abs(a[1]-b[1])/2),0,0,Math.PI*2);g.stroke();return;}
 if(s.tool==='line'){path(g,[a,b]);g.stroke();return;}
 if(s.points.length===1){g.beginPath();g.arc(a[0],a[1],.8+1.5*a[2],0,Math.PI*2);g.fill();return;}
 for(let i=1;i<s.points.length;i++){const q=s.points[i];g.lineWidth=.8+3*q[2];path(g,[s.points[i-1],q]);g.stroke();}
}
function paintSketch(){
 const f=canvasFrame('drawing');if(!f)return;const {g,w,h}=f;
 const ox=w/2+v2.x,oy=h/2+v2.y;
 const gridIn=v2.z<.5?4:1, gap=24*v2.z*gridIn;g.strokeStyle='#203b4e';g.lineWidth=1;g.beginPath();
 for(let x=((ox%gap)+gap)%gap;x<w;x+=gap){g.moveTo(x,0);g.lineTo(x,h);}
 for(let y=((oy%gap)+gap)%gap;y<h;y+=gap){g.moveTo(0,y);g.lineTo(w,y);}
 g.stroke();g.strokeStyle='#31576a';path(g,[[0,oy],[w,oy]]);g.stroke();path(g,[[ox,0],[ox,h]]);g.stroke();
 g.save();g.translate(ox,oy);g.scale(v2.z,v2.z);p.strokes.forEach(s=>mark(g,s));if(stroke)mark(g,stroke);
 const selection=picked(), s=selection.length===1?selection[0]:null;
 for(const shape of selection){
  const b=profileBounds(shape);g.lineWidth=1/v2.z;g.strokeStyle='#f2ead2';g.setLineDash([5/v2.z,4/v2.z]);
  const pad=tool==='select'&&selection.length===1?0:6/v2.z;
  g.strokeRect(b.x-b.w/2-pad,b.z-b.d/2-pad,b.w+2*pad,b.d+2*pad);
  if(tool==='select'&&selection.length===1){
   g.setLineDash([]);g.fillStyle='#f2ead2';const size=10/v2.z;
   for(const [x,y] of shapeCorners(shape))g.fillRect(x-size/2,y-size/2,size,size);
  }
 }
 g.restore();
 g.setLineDash([4,4]);g.strokeStyle='#ffe1a0';g.lineWidth=1;
 if(guides.x!==undefined){const x=ox+guides.x*v2.z;path(g,[[x,0],[x,h]]);g.stroke();}
 if(guides.z!==undefined){const y=oy+guides.z*v2.z;path(g,[[0,y],[w,y]]);g.stroke();}
 g.setLineDash([]);
 const dim=s?profileBounds(s):null, u=units[p.unit];
 $('sketchTag').textContent=(dim?[dim.w,dim.d].map(v=>+(v*MM_PER_PX/u).toFixed(3)).join(' × ')+' '+p.unit+' · ':'')+'FRONT X →  Y ↑ · GRID '+ +(gridIn*25.4/u).toFixed(3)+' '+p.unit;
 $('sketchHelp').textContent=selection.length>1?selection.length+' shapes selected. Their height and spacing carry into 3D.':s?(linkedPart(s)?'Linked outline. Drag a corner in Select / move to resize.':'In Select / move, drag a corner to resize.'):'Draw a box, square or ellipse to start a 3D part.';
 $('pullInto').disabled=!selection.length;
 $('clearPick').disabled=!selection.length;
 $('pullInto').textContent=selection.length>1?'Pull '+selection.length+' into 3D':linkedPart(s)?'Open in 3D':'Pull into 3D';
 $('heightFromWidth').disabled=$('widthFromHeight').disabled=!selection.length;updateUndo();
}
function fitSketch(){
 const c=$('drawing'), w=c.clientWidth||650,h=c.clientHeight||380;
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const s of p.strokes)for(const [x,y] of s.points){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 const z=p.strokes.length?clamp(Math.min((w-50)/Math.max(1,x1-x0),(h-50)/Math.max(1,y1-y0)),.2,1.5):1;
 v2={x:p.strokes.length?-(x0+x1)/2*z:0,y:p.strokes.length?-(y0+y1)/2*z:0,z};paintSketch();
}
function local(e,c){const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
function sketchWorld(pt){
 const c=$('drawing');return [(pt[0]-c.clientWidth/2-v2.x)/v2.z,(pt[1]-c.clientHeight/2-v2.y)/v2.z];
}
function sketchZoom(f,pt){
 const c=$('drawing');pt=pt||[c.clientWidth/2,c.clientHeight/2];
 const [x,y]=sketchWorld(pt);v2.z=clamp(v2.z*f,.15,6);
 v2.x=pt[0]-c.clientWidth/2-x*v2.z;v2.y=pt[1]-c.clientHeight/2-y*v2.z;paintSketch();
}
function updateUndo(){
 const empty=!undoStack.length;$('undo').disabled=empty;$('modelUndo').disabled=empty;
}
function snapUndo(){
 undoStack.push(JSON.stringify({strokes:p.strokes,parts:p.parts}));
 while(undoStack.length>1&&(undoStack.length>35||undoStack.reduce((n,x)=>n+x.length,0)>12e6))undoStack.shift();
 updateUndo();
}
function undoEdit(){
 if(!undoStack.length||gesture||sceneDrag||pull)return;
 const state=JSON.parse(undoStack.pop());p.strokes=state.strokes;p.parts=state.parts;
 if(!p.parts.some(a=>a.id===selected))selected=p.parts[0]?.id||'';
 save('Undid the last edit.');renderInspector();paintSketch();paintModel();updateUndo();
}
$('undo').onclick=$('modelUndo').onclick=undoEdit;
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&pane!=='build'){
  e.preventDefault();undoEdit();
 }
});
$('in').onclick=()=>sketchZoom(1.25);$('out').onclick=()=>sketchZoom(.8);$('resetZoom').onclick=fitSketch;
const draw=$('drawing');
function eraseAt(pt){
 const [x,y]=sketchWorld(pt);const r=12/v2.z;
 const dist=(A,B)=>{const dx=B[0]-A[0],dy=B[1]-A[1],t=clamp(((x-A[0])*dx+(y-A[1])*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-A[0]-t*dx,y-A[1]-t*dy);};
 const i=p.strokes.findLastIndex(s=>{
  const a=s.points[0], b=s.points.at(-1);
  if(s.tool==='rect')return [[a,[b[0],a[1]]],[[b[0],a[1]],b],[b,[a[0],b[1]]],[[a[0],b[1]],a]].some(q=>dist(...q)<r);
  if(s.tool==='ellipse'){const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,rx=Math.max(.1,Math.abs(a[0]-b[0])/2),ry=Math.max(.1,Math.abs(a[1]-b[1])/2);return Math.abs(Math.hypot((x-cx)/rx,(y-cy)/ry)-1)*Math.min(rx,ry)<r&&Math.abs(x-cx)<rx+r&&Math.abs(y-cy)<ry+r;}
  return s.points.some((q,j)=>dist(q,s.points[Math.max(0,j-1)])<r);
 });
 if(i>=0){if(!gesture.erased)snapUndo();gesture.erased=true;p.strokes.splice(i,1);}
}
function snapOffset(anchors,axis,exclude){
 const tolerance=9/v2.z;
 let best={delta:0,guide:undefined,score:Infinity};
 if($('gridSnap').checked){
  const step=24*(v2.z<.5?4:1), t=Math.round(anchors[0]/step)*step, d=t-anchors[0];
  if(Math.abs(d)<=tolerance)best={delta:d,guide:t,score:Math.abs(d)+2/v2.z};
 }
 if($('alignSnap').checked){
  for(const s of p.strokes){
   if(!profileTool(s)||s.points.length<2||exclude.has(s.id))continue;
   const b=profileBounds(s),v=b[axis],half=(axis==='x'?b.w:b.d)/2;
   const targets=[v,v-half,v+half];
   anchors.forEach((anchor,i)=>targets.forEach((t,j)=>{
    const d=t-anchor,score=Math.abs(d)+(i===0&&j===0?0:2/v2.z);
    if(Math.abs(d)<=tolerance&&score<best.score)best={delta:d,guide:t,score};
   }));
  }
 }
 return best;
}
function snappedPoint([x,z],exclude=new Set()){
 const a=snapOffset([x],'x',exclude), b=snapOffset([z],'z',exclude);
 guides={x:a.guide,z:b.guide};return [x+a.delta,z+b.delta];
}
function snapMove(source,dx,dz,excluded){
 const b=profileBounds(source);
 const sx=snapOffset([b.x+dx,b.x+dx-b.w/2,b.x+dx+b.w/2],'x',excluded);
 const sz=snapOffset([b.z+dz,b.z+dz-b.d/2,b.z+dz+b.d/2],'z',excluded);
 guides={x:sx.guide,z:sz.guide};return [dx+sx.delta,dz+sz.delta];
}
function pinch(){
 const [a,b]=[...points.values()];return {d:Math.hypot(a[0]-b[0],a[1]-b[1]),mid:[(a[0]+b[0])/2,(a[1]+b[1])/2]};
}
draw.addEventListener('pointerdown',e=>{
 if(e.button!==0||points.size>=2)return;
 if($('penOnly').checked&&e.pointerType==='touch'&&tool!=='pan')return;
 const pt=local(e,draw);points.set(e.pointerId,pt);draw.setPointerCapture(e.pointerId);
 if(points.size===2){stroke=null;guides={};gesture={mode:'pinch',...pinch(),erased:gesture?.erased,moved:gesture?.moved};paintSketch();return;}
 const mode=tool==='square'?'rect':tool, xy=sketchWorld(pt);
 if(mode==='select'){
  const shapes=picked();
  if(shapes.length===1){
   const source=shapes[0];
   const corner=shapeCorners(source).find(([x,y])=>Math.hypot(x-xy[0],y-xy[1])*v2.z<=15);
   if(corner){gesture={id:e.pointerId,mode:'resize',source,corner,originalXY:xy,moved:false};return;}
  }
  const tolerance=8/v2.z;
  const hits=p.strokes.filter(s=>profileTool(s)&&s.points.length>1).map(s=>{
   const b=profileBounds(s),dx=Math.abs(xy[0]-b.x),dz=Math.abs(xy[1]-b.z);
   const edge=s.tool==='ellipse'?Math.abs(Math.hypot(dx/(b.w/2||1),dz/(b.d/2||1))-1)*Math.min(b.w,b.d)/2:Math.min(Math.abs(dx-b.w/2),Math.abs(dz-b.d/2));
   const hit=s.tool==='ellipse'?Math.hypot(dx/(b.w/2+tolerance),dz/(b.d/2+tolerance))<=1:dx<=b.w/2+tolerance&&dz<=b.d/2+tolerance;
   return {s,edge,hit};
  }).filter(a=>a.hit);
  const s=hits.filter(a=>a.edge<=tolerance).sort((a,b)=>a.edge-b.edge)[0]?.s||hits.at(-1)?.s;
  const current=picked(),has=current.includes(s),multi=$('multiPick').checked||e.shiftKey;
  if(!has&&s)pickProfiles(multi?[...current,s]:[s]);
  if(!s&&!multi)pickProfiles([]);
  const originals=picked();
  gesture={id:e.pointerId,mode,pt,source:s,originals,originalXY:xy,moved:false,toggleOff:multi&&has,collapse:!multi&&has};
  paintSketch();return;
 }
 if(tools.includes(mode)&&p.strokes.length>=4000){message('Sketch has reached its stroke limit.');gesture=null;return;}
 gesture={id:e.pointerId,mode,pt,square:tool==='square'};
 if(mode==='erase')eraseAt(pt);
 if(tools.includes(mode))stroke={id:uid(),tool:mode,color:$('ink').value,points:[[...(['rect','ellipse'].includes(mode)?snappedPoint(xy):xy),e.pointerType==='pen'?e.pressure:.5]]};
 paintSketch();
});
draw.addEventListener('pointermove',e=>{
 if(!points.has(e.pointerId)||!gesture)return;const pt=local(e,draw);points.set(e.pointerId,pt);
 if(gesture.mode==='pinch'){
  if(points.size<2)return;const n=pinch();v2.x+=n.mid[0]-gesture.mid[0];v2.y+=n.mid[1]-gesture.mid[1];
  sketchZoom(n.d/Math.max(1,gesture.d),n.mid);Object.assign(gesture,n);return;
 }
 if(e.pointerId!==gesture.id)return;
 if(gesture.mode==='pan'){v2.x+=pt[0]-gesture.pt[0];v2.y+=pt[1]-gesture.pt[1];gesture.pt=pt;}
 if(gesture.mode==='erase')eraseAt(pt);
 if(gesture.mode==='resize'){
  const xy=sketchWorld(pt);
  if(gesture.moved||Math.hypot(xy[0]-gesture.originalXY[0],xy[1]-gesture.originalXY[1])*v2.z>4){
   if(!gesture.moved)snapUndo();gesture.moved=true;
   setOutline(gesture.source,resizeShape(gesture.source,gesture.corner,snappedPoint(xy,new Set([gesture.source.id]))));
  }
 }
 if(gesture.mode==='select'&&gesture.source){
  const q=sketchWorld(pt),[x,z]=gesture.originalXY,dx=q[0]-x,dz=q[1]-z;
  if(gesture.moved||Math.hypot(dx,dz)*v2.z>4){
   if(!gesture.moved)snapUndo();gesture.moved=true;
   const originals=new Map(gesture.originals.map(s=>[s.id,s]));
   const [x,z]=snapMove(gesture.source,dx,dz,new Set(originals.keys()));
   p.strokes=p.strokes.map(a=>{
    const source=originals.get(a.id);if(!source)return a;
    const s={...source,points:source.points.map(([u,v,w])=>[u+x,v+z,w])};
    const part=linkedPart(s);if(part)matchPartToSketch(part,s);return s;
   });
  }
 }
 if(stroke){
  const xy=sketchWorld(pt);const m=[...(['rect','ellipse'].includes(stroke.tool)?snappedPoint(xy):xy),e.pointerType==='pen'?e.pressure:.5];
  if(stroke.tool==='pen'){if(stroke.points.length<10000)stroke.points.push(m);}
  else{
   if(gesture.square||stroke.tool==='rect'&&e.shiftKey){
    const [x,z]=stroke.points[0], s=Math.max(Math.abs(m[0]-x),Math.abs(m[1]-z));
    m[0]=x+(m[0]<x?-s:s);m[1]=z+(m[1]<z?-s:s);
   }
   stroke.points[1]=m;
  }
 }
 paintSketch();
});
function finishStroke(e,cancelled=false){
 if(!points.delete(e.pointerId))return;
 if(gesture?.mode==='pinch'&&points.size)return;
 if(stroke&&!cancelled){
  if(profileTool(stroke)&&stroke.points.length>1){const b=profileBounds(stroke);if(b.w>=2&&b.d>=2)pickProfiles($('multiPick').checked?[...picked(),stroke]:[stroke]);}
  snapUndo();p.strokes.push(stroke);save();
 }
 else if(gesture?.erased||gesture?.moved){
  if(gesture.moved){if(gesture.mode==='resize')settleStacks();linkTouching(p.parts.filter(a=>getProfile(a.profile)));}
  save();
 }
 else if(!cancelled&&gesture?.mode==='select'&&gesture.source){
  if(gesture.toggleOff)pickProfiles(picked().filter(s=>s.id!==gesture.source.id));
  else if(gesture.collapse)pickProfiles([gesture.source]);
 }
 stroke=null;gesture=null;guides={};paintSketch();
}
draw.onpointerup=e=>finishStroke(e);draw.onpointercancel=e=>finishStroke(e,true);draw.onlostpointercapture=e=>finishStroke(e,true);
draw.addEventListener('wheel',e=>{e.preventDefault();sketchZoom(Math.exp(-e.deltaY*.002),local(e,draw));},{passive:false});
document.querySelectorAll('[data-tool]').forEach(a=>a.onclick=()=>{
 tool=a.dataset.tool;document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(a===b)));
 draw.style.cursor=['pan','select'].includes(tool)?'grab':'crosshair';paintSketch();
});

const rad=Math.PI/180;
function rotate([x,y,z],a){
 const sx=Math.sin(a.rx*rad),cx=Math.cos(a.rx*rad),sy=Math.sin(a.ry*rad),cy=Math.cos(a.ry*rad),sz=Math.sin(a.rz*rad),cz=Math.cos(a.rz*rad);
 [y,z]=[y*cx-z*sx,y*sx+z*cx];[x,z]=[x*cy+z*sy,-x*sy+z*cy];[x,y]=[x*cz-y*sz,x*sz+y*cz];
 return [x,y,z];
}
function transform([x,y,z],a){
 const r=rotate([x*a.w,y*a.h,z*a.d],a);
 return [r[0]+a.x,r[1]+a.y,r[2]+a.z];
}
function halfY(a){
 return Math.abs(rotate([a.w/2,0,0],a)[1])+Math.abs(rotate([0,a.h/2,0],a)[1])+Math.abs(rotate([0,0,a.d/2],a)[1]);
}
function settleStacks(){
 const m=new Map(p.parts.map(a=>[a.id,a])), seen=new Set();
 function visit(a){
  if(seen.has(a.id))return;seen.add(a.id);
  const below=m.get(a.support);
  if(below){visit(below);const y=below.y+halfY(below)+halfY(a);if(a.y!==y){a.y=y;matchSketchToPart(a);}}
 }
 for(const a of p.parts)visit(a);
}
function makeMesh(kind){
 if(kind==='box'||kind==='plane')return {vertices:[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]],polys:[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[4,5,1,0],[3,2,6,7]]};
 const vertices=[],polys=[], n=16,h=kind==='sphere'?10:1;
 for(let j=0;j<=h;j++)for(let i=0;i<n;i++){
  const t=i/n*Math.PI*2;const s=kind==='sphere'?Math.sin(j/h*Math.PI)*.5:.5;
  vertices.push([s*Math.cos(t),kind==='sphere'?-.5*Math.cos(j/h*Math.PI):j-.5,s*Math.sin(t)]);
 }
 for(let j=0;j<h;j++)for(let i=0;i<n;i++){const k=(i+1)%n;polys.push([j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i]);}
 if(kind==='cylinder'){polys.push(Array.from({length:n},(_,i)=>i),Array.from({length:n},(_,i)=>2*n-1-i));}
 return {vertices,polys};
}
const meshes=Object.fromEntries(shapes.map(k=>[k,makeMesh(k)]));
const frontCylinder={vertices:meshes.cylinder.vertices.map(([x,y,z])=>[x,z,-y]),polys:meshes.cylinder.polys};
const meshFor=a=>a.shape==='cylinder'&&a.cylinderAxis==='z'?frontCylinder:meshes[a.shape];
function fitModel(focus){
 if(!p.parts.length){camera={yaw:-.66,pitch:.5,zoom:1,cx:0,cy:25,cz:0};paintModel();return;}
 const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(const a of focus?(Array.isArray(focus)?focus:[focus]):p.parts)for(const v of meshFor(a).vertices){
  const q=transform(v,a);for(let i=0;i<3;i++){box[i]=Math.min(box[i],q[i]);box[i+3]=Math.max(box[i+3],q[i]);}
 }
 const c=$('scene'),w=c.clientWidth||620,h=c.clientHeight||420;
 camera={yaw:-.66,pitch:.5,zoom:clamp(Math.min(w,h)*.73/Math.max(65,Math.hypot(...box.slice(0,3).map((n,i)=>box[i+3]-n))),.0001,40),cx:(box[0]+box[3])/2,cy:(box[1]+box[4])/2,cz:(box[2]+box[5])/2};paintModel();
}
function tint(hex,m){
 const n=parseInt(hex.slice(1),16);
 return 'rgb('+[n>>16,(n>>8)&255,n&255].map(x=>clamp(Math.round(x*m),0,255)).join(',')+')';
}
function paintModel(){
 const f=canvasFrame('scene');if(!f)return;const {g,w,h}=f;
 const c=camera, cy=Math.cos(c.yaw),sy=Math.sin(c.yaw), cp=Math.cos(c.pitch),sp=Math.sin(c.pitch);
 const project=([vx,vy,vz])=>{
  const x=vx-c.cx,y=vy-c.cy,z=vz-c.cz, u=x*cy-z*sy, d=x*sy+z*cy;
  return [w/2+u*c.zoom,h/2-(y*cp-d*sp)*c.zoom,y*sp+d*cp];
 };
 let grid=25.4;
 while(grid*c.zoom<18)grid*=2;
 while(grid*c.zoom>55)grid/=2;
 const gx=Math.round(c.cx/grid)*grid,gz=Math.round(c.cz/grid)*grid,r=grid*23;
 g.strokeStyle='#2d4b5d';g.lineWidth=1;
 for(let i=-23;i<=23;i++){
  const d=i*grid;path(g,[project([gx+d,0,gz-r]),project([gx+d,0,gz+r])]);g.stroke();
  path(g,[project([gx-r,0,gz+d]),project([gx+r,0,gz+d])]);g.stroke();
 }
 g.save();g.setLineDash([5,6]);g.strokeStyle='#9be1d2';g.lineWidth=1.5;
 for(const a of p.parts){const b=p.parts.find(b=>b.id===a.link);if(b){path(g,[project([a.x,a.y,a.z]),project([b.x,b.y,b.z])]);g.stroke();}}
 g.restore();
 const faces=[];
 for(const a of p.parts){
  const {vertices,polys}=meshFor(a);
  const q=vertices.map(v=>project(transform(v,a)));
  for(const [i,poly] of polys.entries()){
   const pts=poly.map(j=>q[j]);let area=0;for(let j=0;j<pts.length;j++){const k=(j+1)%pts.length;area+=pts[j][0]*pts[k][1]-pts[k][0]*pts[j][1];}
   if(Math.abs(area)<.1)continue;
   faces.push({pts,depth:pts.reduce((n,v)=>n+v[2],0)/pts.length,a,shade:.65+((i*11)%9)*.065});
  }
 }
 faces.sort((a,b)=>a.depth-b.depth);facesOnScreen=faces;
 for(const {pts,a,shade} of faces){
  path(g,pts,true);g.fillStyle=tint(a.color,shade);g.fill();
  g.strokeStyle=a.id===selected?'#e6f6e7bc':modelMore.has(a.id)?'#a8f4debd':'#183743ba';
  g.lineWidth=a.id===selected||modelMore.has(a.id)?1.4:.8;g.stroke();
 }
 const a=p.parts.find(b=>b.id===selected);
 $('modelTag').textContent=a?[a.w,a.h,a.d].map(v=>+(v/units[p.unit]).toFixed(3)).join(' × ')+' '+p.unit+' · W × H × D':'3D · ORBIT VIEW';
 const equal=a&&Math.abs(a.w-a.d)/Math.max(a.w,a.d)<.035;
 $('matchHeight').hidden=!a||a.shape!=='box';
 $('matchHeight').textContent=equal?'Make cube':'Height = width';
 paintHandles(a,project,g,w,h);
 const group=selectedParts();
 $('modelHelp').textContent=(group.length>1?group.length+' parts selected · ':'')+(modelMode==='move'?'Drag a part to move it. Drag empty space to orbit.':'Drag to orbit. Tap a part or pull a face.');
 $('centerDepth').disabled=group.length<2;$('modelAll').disabled=!p.parts.length;updateUndo();
 if(!p.parts.length){
  g.fillStyle='#132835';g.fillRect(w/2-94,h/2-19,188,38);
  g.font='14px system-ui';g.fillStyle='#c1d9dc';g.textAlign='center';g.fillText('Add a part to begin',w/2,h/2+5);
 }
}
function modelZoom(f){camera.zoom=clamp(camera.zoom*f,.0001,40);paintModel();}
const scene=$('scene');
function setModelMode(mode){
 modelMode=mode;$('moveMode').setAttribute('aria-pressed',String(mode==='move'));$('orbitMode').setAttribute('aria-pressed',String(mode==='orbit'));scene.style.cursor=mode==='move'?'move':'grab';paintModel();
}
$('moveMode').onclick=()=>setModelMode('move');
$('orbitMode').onclick=()=>setModelMode('orbit');
function moveBasis(){
 const {yaw,pitch,zoom}=camera,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const axes={x:[cy*zoom,sy*sp*zoom],y:[0,-cp*zoom],z:[-sy*zoom,cy*sp*zoom]};
 const keys=[...$('movePlane').value], [u,v]=keys.map(k=>axes[k]);
 return {keys,u,v,det:u[0]*v[1]-u[1]*v[0]};
}
$('movePlane').onchange=()=>{
 setModelMode('move');
 if(Math.abs(moveBasis().det)<camera.zoom**2*.12){
  const mode=$('movePlane').value;
  camera.yaw=mode==='yz'?-Math.PI/2:0;camera.pitch=mode==='xz'?Math.PI/2:0;
  paintModel();
 }
};
function modelDelta(dx,dy,{keys,u,v,det}){
 let a,b;
 if(Math.abs(det)>camera.zoom**2*.12){
  a=(dx*v[1]-dy*v[0])/det;b=(u[0]*dy-u[1]*dx)/det;
 }else{
  // When the move plane is nearly edge-on, project onto its more visible axis.
  const nu=u[0]**2+u[1]**2,nv=v[0]**2+v[1]**2;
  a=nu>nv?(dx*u[0]+dy*u[1])/Math.max(nu,1e-8):0;
  b=nv>=nu?(dx*v[0]+dy*v[1])/Math.max(nv,1e-8):0;
 }
 return {[keys[0]]:a,[keys[1]]:b};
}
function centerDepth(){
 const group=selectedParts(), primary=chosen();if(group.length<2||!primary)return;
 snapUndo();
 for(const a of group)a.z=primary.z;
 linkTouching(group);save('Selected parts share a depth center.');renderInspector();paintModel();
}
$('centerDepth').onclick=centerDepth;
function contains(poly,[x,y]){
 let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [xi,yi]=poly[i], [xj,yj]=poly[j];
  if(((yi>y)!==(yj>y))&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
 }return inside;
}
scene.onpointerdown=e=>{
 if(e.button!==0||sceneDrag)return;
 const pt=local(e,scene), face=facesOnScreen.findLast(f=>contains(f.pts,pt));
 scene.setPointerCapture(e.pointerId);
 sceneDrag={id:e.pointerId,pt,start:pt,face:face?.a,kind:modelMode==='move'&&face?'move':'orbit',moved:false,basis:moveBasis(),multi:$('modelMulti').checked||e.shiftKey};
};
scene.onpointermove=e=>{
 if(sceneDrag?.id!==e.pointerId)return;const n=local(e,scene),d=sceneDrag;
 if(!d.moved&&Math.hypot(n[0]-d.start[0],n[1]-d.start[1])<=4)return;
 if(!d.moved){
  d.moved=true;
  if(d.kind==='move'){
   const group=selectedParts();
   if(!group.includes(d.face))selectParts(d.multi?[...group,d.face]:[d.face],d.face);
   d.origins=selectedParts().map(a=>({a,x:a.x,y:a.y,z:a.z}));snapUndo();
  }
 }
 if(d.kind==='move'){
  const step=modelDelta(n[0]-d.start[0],n[1]-d.start[1],d.basis);
  for(const row of d.origins){
   for(const key of ['x','y','z'])row.a[key]=clamp(row[key]+(step[key]||0),-1e6,1e6);
   matchSketchToPart(row.a);
  }
 }else{
  camera.yaw-=(n[0]-d.pt[0])*.009;camera.pitch=clamp(camera.pitch+(n[1]-d.pt[1])*.008,-Math.PI/2,Math.PI/2);
 }
 d.pt=n;paintModel();
};
function finishScene(e,clicked){
 if(sceneDrag?.id!==e.pointerId)return;const d=sceneDrag;sceneDrag=null;
 if(d.moved&&d.kind==='move'){
  linkTouching(d.origins.map(r=>r.a));save();renderInspector();paintModel();return;
 }
 if(!d.moved&&clicked&&d.face){
  const group=selectedParts();
  if(d.multi&&group.includes(d.face))selectParts(group.filter(a=>a!==d.face));
  else selectParts(d.multi?[...group,d.face]:[d.face],d.face);
  renderInspector();paintModel();
 }
}
scene.onpointerup=e=>finishScene(e,true);
scene.onpointercancel=scene.onlostpointercapture=e=>finishScene(e,false);
scene.addEventListener('wheel',e=>{e.preventDefault();modelZoom(Math.exp(-e.deltaY*.002));},{passive:false});
$('modelOut').onclick=()=>modelZoom(.8);$('modelIn').onclick=()=>modelZoom(1.25);$('modelHome').onclick=()=>fitModel();$('modelFront').onclick=()=>{fitModel();camera.yaw=0;camera.pitch=0;paintModel();};
function adjustHeight(a,h){const base=a.y-halfY(a);a.h=clamp(h,.1,1e6);a.y=base+halfY(a);settleStacks();}
function chosen(){return p.parts.find(a=>a.id===selected);}
const faceDefs=[
 {key:'xp',dim:'w',axis:[1,0,0],label:'+X',name:'positive X face'},
 {key:'xn',dim:'w',axis:[-1,0,0],label:'−X',name:'negative X face'},
 {key:'yp',dim:'h',axis:[0,1,0],label:'+Y',name:'top face'},
 {key:'yn',dim:'h',axis:[0,-1,0],label:'−Y',name:'bottom face'},
 {key:'zp',dim:'d',axis:[0,0,1],label:'+Z',name:'positive Z face'},
 {key:'zn',dim:'d',axis:[0,0,-1],label:'−Z',name:'negative Z face'}
];
let pull=null;
const controls=new Map();
for(const f of faceDefs){
 const el=element('button','↔ '+f.label,'pull-handle');el.hidden=true;
 el.setAttribute('aria-label','Pull '+f.name);el.title='Drag the '+f.name+' to resize';
 el.dataset.face=f.key;$('faceHandles').append(el);
 const state={el};controls.set(f.key,state);
 el.onpointerdown=e=>{
  const a=chosen();if(!a||e.button!==0||pull||!state.vector)return;
  pull={id:e.pointerId,a,f,x:e.clientX,y:e.clientY,amount:a[f.dim],origin:[a.x,a.y,a.z],normal:state.normal,vector:state.vector,recorded:false};
  el.setPointerCapture(e.pointerId);e.preventDefault();
 };
 el.onpointermove=e=>{
  if(pull?.id!==e.pointerId||pull.f!==f)return;
  const [dx,dy]=pull.vector;
  const delta=((e.clientX-pull.x)*dx+(e.clientY-pull.y)*dy)/Math.max(dx*dx+dy*dy,1e-8);
  if(!pull.recorded){if(Math.abs(delta)<.001)return;snapUndo();pull.recorded=true;}
  changeFace(pull.a,f,pull.normal,pull.origin,pull.amount,delta);paintModel();
 };
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
  if(pull?.id!==e.pointerId||pull.f!==f)return;
  pull=null;save();renderInspector();paintModel();
 };
 el.onkeydown=e=>{
  const a=chosen(),positive=['ArrowUp','ArrowRight'].includes(e.key);
  if(!a||!state.normal||(!positive&&!['ArrowDown','ArrowLeft'].includes(e.key)))return;
  e.preventDefault();snapUndo();
  changeFace(a,f,state.normal,[a.x,a.y,a.z],a[f.dim],(positive?1:-1)*units[p.unit]*(e.shiftKey?1:.1));
  save();renderInspector();paintModel();
 };
}
function changeFace(a,f,normal,origin,amount,delta){
 a[f.dim]=clamp(amount+delta,.1,1e6);
 const half=(a[f.dim]-amount)/2;
 [a.x,a.y,a.z]=normal.map((c,i)=>origin[i]+half*c);
 if(f.key==='yn'&&Math.abs(delta)>.01)a.support='';
 if(getProfile(a.profile))matchSketchToPart(a);
 settleStacks();
}
function paintHandles(a,project,g,w,h){
 const taken=[];
 for(const f of faceDefs){
  const r=controls.get(f.key), el=r.el;
  if(!a||(!['box','plane'].includes(a.shape)&&!(a.shape==='cylinder'&&a.cylinderAxis==='z'?['zp','zn']:['yp','yn']).includes(f.key))){
   el.hidden=true;continue;
  }
  const normal=rotate(f.axis,a);
  const center=transform(f.axis.map(n=>n/2),a), pivot=project(center), tip=project(center.map((x,i)=>x+normal[i]));
  let dx=tip[0]-pivot[0],dy=tip[1]-pivot[1],len=Math.hypot(dx,dy);
  const dot=tip[2]-pivot[2], active=pull?.f===f;
  if(!active&&dot<=.02){el.hidden=true;continue;}
  // A head-on face still gets a handle; screen-up is the drag axis.
  if(len<camera.zoom*.11){dx=0;dy=-camera.zoom;len=camera.zoom;}
  const other=[0,1,2].filter(i=>f.axis[i]===0), face=[pivot];
  if(['box','plane'].includes(a.shape))for(const [u,v] of [[-.39,-.39],[.39,-.39],[-.39,.39],[.39,.39],[.39,0],[-.39,0],[0,.39],[0,-.39]]){
   const q=f.axis.map(n=>n/2);q[other[0]]=u;q[other[1]]=v;face.push(project(transform(q,a)));
  }
  const pt=face.find(q=>{
   const cover=facesOnScreen.findLast(b=>contains(b.pts,q));
   return !cover||cover.a===a||cover.depth<=q[2]+1;
  })||(active?pivot:null);
  if(!pt){el.hidden=true;continue;}
  r.vector=[dx,dy];r.normal=normal;
  const ux=dx/len,uy=dy/len;
  let hx,hy;
  for(const pad of [20,42,65,88,110]){
   hx=clamp(pt[0]+ux*pad,28,w-28);hy=clamp(pt[1]+uy*pad,21,h-21);
   if(!taken.some(([x,y])=>Math.abs(hx-x)<52&&Math.abs(hy-y)<38))break;
  }
  if(taken.some(([x,y])=>Math.abs(hx-x)<52&&Math.abs(hy-y)<38)){
   const candidate=[hy-42,hy+42,hy-84,hy+84].find(y=>y>=21&&y<=h-21&&!taken.some(([x,z])=>Math.abs(hx-x)<52&&Math.abs(y-z)<38));
   if(candidate!==undefined)hy=candidate;
  }
  taken.push([hx,hy]);
  el.textContent=(Math.abs(dx)>Math.abs(dy)*1.2?'↔':Math.abs(dy)>Math.abs(dx)*1.2?'↕':dx*dy>0?'⤡':'⤢')+' '+f.label;
  el.style.left=hx+'px';el.style.top=hy+'px';el.hidden=false;
  g.strokeStyle='#9be1d2';g.lineWidth=1.2;path(g,[pt,[hx,hy]]);g.stroke();
 }
}
$('matchHeight').onclick=()=>{
 const a=chosen();if(!a)return;snapUndo();
 if(Math.abs(a.w-a.d)/Math.max(a.w,a.d)<.035){a.d=a.w;matchSketchToPart(a);}
 adjustHeight(a,a.w);matchSketchToPart(a);save();renderInspector();paintModel();
};
const observer=new ResizeObserver(()=>{if(pane==='model')paintModel();else if(pane==='sketch')paintSketch();});
observer.observe($('sketch'));observer.observe($('model'));
selectProject(p);setModelMode('move');
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});
