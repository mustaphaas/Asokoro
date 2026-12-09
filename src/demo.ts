// Isolated, browser-only demo engine. Never calls production APIs.
export type DemoRow = Record<string, any>;
type Data = Record<string, DemoRow[]>;
const key='asokoro-demo-v2';
const date=()=>new Date().toISOString().slice(0,19).replace('T',' ');
const id=()=> 'demo-'+crypto.randomUUID();
const initial=():Data=>({
 materials:[
 {id:'dm1',sku:'CEM-001',name:'Dangote Cement 50kg',category:'Civil Works',unit:'bags',stock:240,min_stock:80,unit_cost:9500,created_at:date()},
 {id:'dm2',sku:'STE-012',name:'16mm Reinforcement Bars',category:'Steel',unit:'lengths',stock:65,min_stock:40,unit_cost:13800,created_at:date()},
 {id:'dm3',sku:'SAN-004',name:'Sharp Sand',category:'Aggregates',unit:'tonnes',stock:18,min_stock:20,unit_cost:16000,created_at:date()},
 {id:'dm4',sku:'BLK-006',name:'6-inch Concrete Blocks',category:'Masonry',unit:'pieces',stock:1250,min_stock:500,unit_cost:510,created_at:date()}],
 buildings:[{id:'db1',name:'Block A',location:'North Wing',created_at:date()},{id:'db2',name:'Block B',location:'South Wing',created_at:date()},{id:'db3',name:'Block C',location:'Central Estate',created_at:date()}],
 suppliers:[{id:'ds1',name:'Abuja Building Supplies',contact:'Sales Office',phone:'—',created_at:date()},{id:'ds2',name:'Capital Steel Depot',contact:'Operations',phone:'—',created_at:date()}],
 receipts:[{id:'dr1',reference:'GRN-DEMO-001',material_id:'dm1',supplier_id:'ds1',building_id:'db1',quantity:120,unit_cost:9500,created_by_name:'Demo Storekeeper',created_at:date()}],
 requisitions:[{id:'dq1',reference:'REQ-DEMO-001',building_id:'db2',requested_by:'du1',requester:'Demo Site Engineer',purpose:'Foundation works',status:'pending',created_at:date()},
 {id:'dq2',reference:'REQ-DEMO-002',building_id:'db1',requested_by:'du1',requester:'Demo Site Engineer',purpose:'Wall construction',status:'approved',created_at:date()}],
 requisition_lines:[{id:'dl1',requisition_id:'dq1',material_id:'dm1',quantity:40},{id:'dl2',requisition_id:'dq2',material_id:'dm4',quantity:150}],
 movements:[{id:'dv1',material_id:'dm1',quantity:120,movement_type:'received',document_id:'dr1',building_id:'db1',performed_by_name:'Demo Storekeeper',created_at:date()}],
 users:[{id:'du0',name:'Demo Administrator',email:'demo.admin@asokoro.test',role:'admin',enabled:1,created_at:date()},
 {id:'du1',name:'Demo Site Engineer',email:'engineer@asokoro.test',role:'viewer',enabled:1,created_at:date()}],issues:[]
});
function load():Data{
 try{const saved=localStorage.getItem(key);if(saved){const data=JSON.parse(saved) as Data;if(data&&Array.isArray(data.materials)&&Array.isArray(data.requisitions))return data;}}catch{}
 return initial();
}
const save=(data:Data)=>localStorage.setItem(key,JSON.stringify(data));
function valid(condition:unknown,msg:string):asserts condition{if(!condition)throw new Error(msg);}
const nameOf=(rows:DemoRow[],id:unknown)=>rows.find(r=>r.id===id)?.name||'—';
const unique=(data:Data,table:string,field:string,value:unknown)=>!data[table].some(r=>String(r[field]).toLowerCase()===String(value).toLowerCase());
function enriched(data:Data,table:string):DemoRow[]{
 if(table==='issues-ledger')return enriched(data,'movements').filter(m=>m.movement_type==='issued');
 if(table==='requisitions')return data.requisitions.map(r=>({...r,building:nameOf(data.buildings,r.building_id),requester:r.requester||nameOf(data.users,r.requested_by),line_count:data.requisition_lines.filter(l=>l.requisition_id===r.id).length})).reverse();
 if(table==='receipts')return data.receipts.map(r=>({...r,material:nameOf(data.materials,r.material_id),supplier:nameOf(data.suppliers,r.supplier_id),building:nameOf(data.buildings,r.building_id)})).reverse();
 if(table==='movements')return data.movements.map(r=>({...r,material:nameOf(data.materials,r.material_id),building:nameOf(data.buildings,r.building_id)})).reverse();
 return (data[table]||[]).slice();
}
export async function demoRequest(path:string,body?:DemoRow):Promise<DemoRow>{
 const data=load();
 if(path==='dashboard')return {materials:data.materials.length,valuation:data.materials.reduce((a,m)=>a+Number(m.stock)*Number(m.unit_cost),0),pending:data.requisitions.filter(r=>r.status==='pending').length,low:data.materials.filter(m=>Number(m.stock)<=Number(m.min_stock)).length,buildings:data.buildings.length,suppliers:data.suppliers.length};
 if(!body){
  if(path.endsWith('/lines')){const reqId=path.split('/')[1];return {rows:data.requisition_lines.filter(l=>l.requisition_id===reqId).map(l=>({...l,material:nameOf(data.materials,l.material_id)}))};}
  return {rows:enriched(data,path)};
 }
 const b=body,current=date();
 if(['materials','buildings','suppliers','users'].includes(path)){
  valid(typeof b.name==='string'&&b.name.trim(),'Name required');
  if(path==='materials'){
   valid(b.sku&&b.unit,'Stock code and unit are required');
   valid(unique(data,path,'sku',b.sku),'Stock code already exists');
   valid(Number.isFinite(Number(b.unit_cost))&&Number(b.unit_cost)>=0&&Number.isFinite(Number(b.min_stock))&&Number(b.min_stock)>=0,'Invalid cost or minimum stock');
   data.materials.push({id:id(),sku:String(b.sku).trim(),name:String(b.name).trim(),unit:b.unit,category:b.category||'General',unit_cost:Number(b.unit_cost),min_stock:Number(b.min_stock),stock:0,created_at:current});
  }else if(path==='users'){
   valid(b.email&&String(b.email).includes('@'),'Email required');
   valid(unique(data,path,'email',b.email),'Email already exists');
   valid(['admin','manager','storekeeper','viewer'].includes(b.role),'Invalid role');
   data.users.push({id:id(),name:b.name,email:b.email,role:b.role,enabled:1,created_at:current});
  }else{
   valid(unique(data,path,'name',b.name),'Name already exists');
   data[path].push({id:id(),...b,created_at:current});
  }
 }else if(path==='receipts'){
  const mat=data.materials.find(m=>m.id===b.material_id);
  valid(mat,'Select a valid material');
  const qty=Number(b.quantity);
  valid(Number.isFinite(qty)&&qty>0,'Quantity must be greater than zero');
  valid(Number.isFinite(Number(b.unit_cost))&&Number(b.unit_cost)>=0,'Invalid unit cost');
  valid(b.reference&&unique(data,path,'reference',b.reference),'Receipt reference is required and must be unique');
  if(b.supplier_id)valid(data.suppliers.some(s=>s.id===b.supplier_id),'Select a valid supplier');
  if(b.building_id)valid(data.buildings.some(s=>s.id===b.building_id),'Select a valid building');
  const receiptId=id();
  data.receipts.push({id:receiptId,...b,quantity:qty,unit_cost:Number(b.unit_cost),created_by_name:'Demo Administrator',created_at:current});
  mat.stock=Number(mat.stock)+qty;
  data.movements.push({id:id(),material_id:mat.id,quantity:qty,movement_type:'received',document_id:receiptId,building_id:b.building_id||null,performed_by_name:'Demo Administrator',created_at:current});
 }else if(path==='requisitions'){
  valid(b.reference&&unique(data,path,'reference',b.reference),'Unique requisition reference required');
  valid(data.buildings.some(x=>x.id===b.building_id),'Select a building');
  valid(Array.isArray(b.lines)&&b.lines.length>0,'At least one material is required');
  const seen=new Set<string>();const lines:DemoRow[]=[];
  for(const line of b.lines){
   const qty=Number(line.quantity);
   valid(data.materials.some(m=>m.id===line.material_id),'Select a valid material');
   valid(Number.isFinite(qty)&&qty>0,'All quantities must be positive');
   valid(!seen.has(line.material_id),'Duplicate material in requisition');
   seen.add(line.material_id);lines.push({id:id(),material_id:line.material_id,quantity:qty});
  }
  const reqId=id();
  data.requisitions.push({id:reqId,reference:b.reference,building_id:b.building_id,requested_by:'du0',requester:'Demo Administrator',purpose:b.purpose||'',status:'pending',created_at:current});
  data.requisition_lines.push(...lines.map(l=>({...l,requisition_id:reqId})));
 }else{
  const match=path.match(/^requisitions\/([^/]+)\/(approve|reject|issue)$/);
  valid(match,'Unsupported demo operation');
  const [,reqId,action]=match;
  const req=data.requisitions.find(r=>r.id===reqId);
  valid(req,'Request not found');
  if(action==='approve'||action==='reject'){
   valid(req.status==='pending','Request already reviewed');
   req.status=action==='approve'?'approved':'rejected';req.reviewed_by='du0';req.reviewed_at=current;
  }else{
   valid(req.status==='approved','Approve requisition before issuing');
   const lines=data.requisition_lines.filter(l=>l.requisition_id===reqId);
   valid(lines.length,'Requisition has no materials');
   for(const line of lines){
    const mat=data.materials.find(m=>m.id===line.material_id);
    valid(mat&&Number(mat.stock)>=Number(line.quantity),'Insufficient stock for '+(mat?.name||'material'));
   }
   const issueId=id();
   for(const line of lines){
    const mat=data.materials.find(m=>m.id===line.material_id)!;
    mat.stock=Number(mat.stock)-Number(line.quantity);
    data.movements.push({id:id(),material_id:mat.id,quantity:-Number(line.quantity),movement_type:'issued',document_id:issueId,building_id:req.building_id,performed_by_name:'Demo Administrator',created_at:current});
   }
   req.status='issued';data.issues.push({id:issueId,requisition_id:reqId,issued_by:'du0',created_at:current});
  }
 }
 save(data);return {ok:true};
}
export function resetDemo(){localStorage.removeItem(key);}
export function exportDemo(table:string){
 const rows=enriched(load(),table),fields=rows.length?Object.keys(rows[0]):['status'];
 const cell=(v:unknown)=>{
  const val=String(v??'');
  const safe=/^\s*[=+\-@]/.test(val)?"'"+val:val;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 const csv=[fields.map(cell).join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download='asokoro-demo-'+table+'.csv';anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
}
