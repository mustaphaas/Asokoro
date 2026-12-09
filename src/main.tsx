import React,{useEffect,useState} from 'react';
import{createRoot}from'react-dom/client';
import{LayoutDashboard,Package,Truck,ClipboardList,ClipboardCheck,Building2,Users,BarChart3,Settings,LogOut,Plus,Download,AlertTriangle,Menu,Boxes,Search,ShieldCheck}from'lucide-react';
import './style.css';
import {demoRequest,resetDemo,exportDemo} from './demo';
type Row=Record<string,any>;
const pages=[['Dashboard',LayoutDashboard],['Inventory',Package],['Goods Received',Truck],['Material Requisitions',ClipboardList],['Material Issues',ClipboardCheck],['Buildings',Building2],['Suppliers',Boxes],['Reports',BarChart3],['User Management',Users],['Settings',Settings]] as const;
const routes:Record<string,string>={'Inventory':'materials','Goods Received':'receipts','Material Requisitions':'requisitions','Material Issues':'movements','Buildings':'buildings','Suppliers':'suppliers','User Management':'users'};
const fmt=new Intl.NumberFormat('en-NG',{maximumFractionDigits:2}),naira=(v:number)=>'₦'+fmt.format(Number(v)||0);
async function api(path:string,opts?:RequestInit):Promise<Row>{
 const r=await fetch('/api/'+path,{credentials:'same-origin',...opts,headers:{...(opts?.body?{'Content-Type':'application/json'}:{})}});
 const data:Row=await r.json() as Row;if(!r.ok)throw new Error(data.error||'Request failed');return data;
}
const demoData:Record<string,Row[]>={
 materials:[{id:'demo-m1',sku:'CEM-001',name:'Dangote Cement 50kg',category:'Civil Works',unit:'bags',stock:240,min_stock:80,unit_cost:9500},{id:'demo-m2',sku:'STE-012',name:'16mm Reinforcement Bars',category:'Steel',unit:'lengths',stock:65,min_stock:40,unit_cost:13800},{id:'demo-m3',sku:'SAN-004',name:'Sharp Sand',category:'Aggregates',unit:'tonnes',stock:18,min_stock:20,unit_cost:16000},{id:'demo-m4',sku:'BLK-006',name:'6-inch Concrete Blocks',category:'Masonry',unit:'pieces',stock:1250,min_stock:500,unit_cost:510}],
 buildings:[{id:'demo-b1',name:'Block A',location:'North Wing'},{id:'demo-b2',name:'Block B',location:'South Wing'},{id:'demo-b3',name:'Block C',location:'Central Estate'}],
 suppliers:[{id:'demo-s1',name:'Abuja Building Supplies',contact:'Sales Office',phone:'—'},{id:'demo-s2',name:'Capital Steel Depot',contact:'Operations',phone:'—'}],
 receipts:[{id:'demo-r1',reference:'GRN-DEMO-001',material:'Dangote Cement 50kg',quantity:120,supplier:'Abuja Building Supplies',building:'Block A',created_by_name:'Demo Storekeeper',created_at:'Sample record'}],
 requisitions:[{id:'demo-q1',reference:'REQ-DEMO-001',building:'Block B',requester:'Demo Site Engineer',purpose:'Foundation works',status:'pending',created_at:'Sample record'},{id:'demo-q2',reference:'REQ-DEMO-002',building:'Block A',requester:'Demo Site Engineer',purpose:'Wall construction',status:'approved',created_at:'Sample record'}],
 movements:[{id:'demo-v1',material:'Dangote Cement 50kg',quantity:120,movement_type:'received',building:'Block A',performed_by_name:'Demo Storekeeper',created_at:'Sample record'}]
};
const demoStats={materials:4,valuation:240*9500+65*13800+18*16000+1250*510,pending:1,low:1,buildings:3,suppliers:2};
function App(){
 const[user,setUser]=useState<Row|null>(null),[loading,setLoading]=useState(true),[setup,setSetup]=useState(false),[isDemo,setIsDemo]=useState(false);
 const[page,setPage]=useState('Dashboard'),[rows,setRows]=useState<Row[]>([]),[materials,setMaterials]=useState<Row[]>([]),[buildings,setBuildings]=useState<Row[]>([]),[suppliers,setSuppliers]=useState<Row[]>([]);
 const[stats,setStats]=useState<Row>({}),[activity,setActivity]=useState<Row[]>([]),[requests,setRequests]=useState<Row[]>([]),[form,setForm]=useState<Row>({}),[lines,setLines]=useState<Row[]>([{material_id:'',quantity:1}]),[modal,setModal]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[mobile,setMobile]=useState(false),[query,setQuery]=useState('');
 useEffect(()=>{(async()=>{try{setUser((await api('me')).user)}catch{try{setSetup((await api('setup/status')).needsSetup)}catch{}}finally{setLoading(false)}})()},[]);
 async function refresh(){
  if(!user)return;
  if(isDemo){const [st,mat,bl,sup,mov,req]=await Promise.all([demoRequest('dashboard'),demoRequest('materials'),demoRequest('buildings'),demoRequest('suppliers'),demoRequest('movements'),demoRequest('requisitions')]);setStats(st);setMaterials(mat.rows);setBuildings(bl.rows);setSuppliers(sup.rows);setActivity(mov.rows);setRequests(req.rows);setRows(routes[page]?(await demoRequest(routes[page])).rows:[]);return;}
  try{
   const [s,m,b,sp,mov,req]=await Promise.all([api('dashboard'),api('materials'),api('buildings'),api('suppliers'),api('movements'),api('requisitions')]);
   setStats(s);setMaterials(m.rows);setBuildings(b.rows);setSuppliers(sp.rows);setActivity(mov.rows);setRequests(req.rows);
   const route=routes[page];setRows(route?(await api(route)).rows:[]);
  }catch(e:any){setError(e.message)}
 }
 useEffect(()=>{void refresh()},[page,user,isDemo]);
 const canManage=['admin','manager'].includes(user?.role||'');const canStore=['admin','manager','storekeeper'].includes(user?.role||'');
 function navigate(p:string){setPage(p);setMobile(false);setQuery('');setError('');setMessage('')}
 function open(){setForm({});setLines([{material_id:'',quantity:1}]);setError('');setModal(true)}
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');
  try{
   let target=routes[page],value={...form};
   if(page==='Inventory'){value.unit_cost=Number(form.unit_cost||0);value.min_stock=Number(form.min_stock||0)}
   if(page==='Goods Received'){value.quantity=Number(form.quantity);value.unit_cost=Number(form.unit_cost||0);if(!materials.some(m=>m.id===value.material_id))throw new Error('Select a registered inventory material');if(!Number.isFinite(value.quantity)||value.quantity<=0)throw new Error('Goods received quantity must be greater than zero');}
   if(page==='Material Requisitions'){value.lines=lines.map(l=>({material_id:l.material_id,quantity:Number(l.quantity)}))}
   if(isDemo)await demoRequest(target,value);else await api(target,{method:'POST',body:JSON.stringify(value)});setModal(false);setMessage('Record saved successfully');await refresh();
  }catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 async function action(id:string,a:string){
  if(!confirm('Confirm '+a+' this requisition?'))return;
  setBusy(true);setError('');
  try{if(isDemo)await demoRequest('requisitions/'+id+'/'+a,{});else await api('requisitions/'+id+'/'+a,{method:'POST',body:'{}'});setMessage('Requisition '+a+'d successfully');await refresh()}catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 function enterDemo(role:'admin'|'viewer'){
  setIsDemo(true);
  setUser(role==='admin'?{id:'demo-admin',name:'Demo Administrator',email:'demo.admin@asokoro.test',role:'admin'}:{id:'demo-local',name:'Demo Viewer',email:'demo@asokoro.test',role:'viewer'});
  setForm({});setSetup(false);setError('');setPage('Dashboard');
 }
 async function login(e:React.FormEvent){
  e.preventDefault();setError('');setBusy(true);
  try{
   const email=String(form.email||'').trim().toLowerCase();
   const password=String(form.password||'');
   // Demo identities have no real D1 account; never submit their credentials to the production API.
   if(email==='demo.admin@asokoro.test'&&password==='DemoAdmin123!'){enterDemo('admin');return;}
   if(email==='demo@asokoro.test'&&password==='Demo123456!'){enterDemo('viewer');return;}
   if(setup){await api('setup',{method:'POST',body:JSON.stringify(form)});setSetup(false);setMessage('Administrator created. Please sign in.');setForm({});}
   else {setUser((await api('login',{method:'POST',body:JSON.stringify({...form,email})})).user);setForm({});}
  }catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 async function logout(){if(!isDemo)await api('logout',{method:'POST',body:'{}'}).catch(()=>{});setIsDemo(false);setUser(null);setPage('Dashboard')}
 const title='WHITE DIAMOND PRIORITY DEVELOPMENT LTD';
 function field(name:string,label:string,kind='text',options?:Row[]|string[],required=true){
  return <label className="field" key={name}><span>{label}</span>{options?<select required={required} value={form[name]||''} onChange={e=>setForm({...form,[name]:e.target.value})}><option value="">Select {label}</option>{options.map((o:any)=><option key={typeof o==='string'?o:o.id} value={typeof o==='string'?o:o.id}>{typeof o==='string'?o:o.name}</option>)}</select>:<input required={required} type={kind} min={kind==='number'?0:undefined} step={kind==='number'?'any':undefined} value={form[name]??''} onChange={e=>setForm({...form,[name]:kind==='number'?Number(e.target.value):e.target.value})}/>}</label>;
 }
 const formFields=()=>{
  if(page==='Inventory')return <>{field('sku','Stock Code / SKU')}{field('name','Material Name')}{field('category','Category','text',undefined,false)}{field('unit','Unit (bags, pcs, tonnes)')}{field('unit_cost','Unit Cost (₦)','number')}{field('min_stock','Minimum Stock','number')}</>;
  if(page==='Buildings')return <>{field('name','Building / Block Name')}{field('location','Location','text',undefined,false)}</>;
  if(page==='Suppliers')return <>{field('name','Supplier Name')}{field('contact','Contact Person','text',undefined,false)}{field('phone','Phone','text',undefined,false)}</>;
  if(page==='Goods Received'){const selected=materials.find(m=>m.id===form.material_id);const qty=Number(form.quantity||0);return <><p className="form-intro">Select a material from the inventory register. Saving this receipt adds its accepted quantity to available stock automatically.</p>{field('reference','GRN Reference')}<label className="field"><span>Select existing inventory material</span><select required value={form.material_id||''} onChange={e=>{const item=materials.find(m=>m.id===e.target.value);setForm(prev=>({...prev,material_id:e.target.value,unit_cost:item?Number(item.unit_cost):0}));}}><option value="">Choose inventory material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.sku} · {m.name} — {fmt.format(Number(m.stock))} {m.unit} available</option>)}</select></label>{!materials.length&&<p className="error">No inventory materials exist. Register a material under Inventory first.</p>}{field('quantity','Quantity Received','number')}{field('unit_cost','Unit Cost (₦)','number')}{selected&&<div className="receipt-stock-preview"><div><span>Current balance</span><strong>{fmt.format(Number(selected.stock))} {selected.unit}</strong></div><div><span>Incoming quantity</span><strong className="positive">+{fmt.format(Math.max(0,qty))} {selected.unit}</strong></div><div className="preview-total"><span>Balance after receipt</span><strong>{fmt.format(Number(selected.stock)+Math.max(0,qty))} {selected.unit}</strong></div></div>}{field('supplier_id','Supplier','text',suppliers,false)}{field('building_id','Building / Location','text',buildings,false)}{field('notes','Delivery remarks','text',undefined,false)}</>}
  if(page==='User Management')return <>{field('name','Full Name')}{field('email','Email','email')}{field('role','Role','text',['admin','manager','storekeeper','viewer'])}{field('password','Initial Password (12+ characters)','password')}</>;
  if(page==='Material Requisitions')return <>{field('reference','Request Reference')}{field('building_id','Building','text',buildings)}{field('purpose','Purpose','text',undefined,false)}<h4>Requested Materials</h4>{lines.map((l,i)=><div className="line" key={i}><select required value={l.material_id} onChange={e=>setLines(lines.map((x,n)=>n===i?{...x,material_id:e.target.value}:x))}><option value="">Select material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.name} ({fmt.format(m.stock)} {m.unit} available)</option>)}</select><input type="number" required step="any" min="0.001" value={l.quantity} onChange={e=>setLines(lines.map((x,n)=>n===i?{...x,quantity:Number(e.target.value)}:x))}/>{lines.length>1&&<button type="button" className="small" onClick={()=>setLines(lines.filter((_,n)=>n!==i))}>Remove</button>}</div>)}<button type="button" className="ghost" onClick={()=>setLines([...lines,{material_id:'',quantity:1}])}>+ Add material</button></>;
  return null;
 };
 if(loading)return <div className="center">Loading Asokoro Estate Store...</div>;
 if(!user)return <main className="login"><div className="login-panel"><div className="logo big"><Boxes size={29}/></div><p className="eyebrow">WHITE DIAMOND PRIORITY DEVELOPMENT LTD</p><h1>Asokoro Estate</h1><p className="subtitle">Construction Store Management System</p><h2>{setup?'Initial administrator setup':'Welcome back'}</h2><p className="hint">{setup?'Create your first administrator account with the private bootstrap token.':'Sign in to manage estate materials and stock.'}</p><form onSubmit={login}>{setup&&<><label>Setup token<input type="password" required value={form.token||''} onChange={e=>setForm({...form,token:e.target.value})}/></label><label>Full name<input required value={form.name||''} onChange={e=>setForm({...form,name:e.target.value})}/></label></>}<label>Email<input type="email" required value={form.email||''} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Password<input type="password" required minLength={setup?12:1} value={form.password||''} onChange={e=>setForm({...form,password:e.target.value})}/></label>{error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}<button className="primary full" disabled={busy}>{busy?'Processing...':setup?'Create administrator':'Sign in'}</button></form><div className="demo-login"><p><strong>Explore demonstration accounts</strong></p><p className="hint">Fictional data only. Demo actions stay in this browser and never write to D1.</p><button className="primary full" type="button" onClick={()=>enterDemo('admin')}>Enter Demo Administrator</button><button className="ghost full" type="button" onClick={()=>enterDemo('viewer')}>View Demo Dashboard (Read only)</button><p className="hint">Demo admin: demo.admin@asokoro.test / DemoAdmin123!</p></div><p className="copyright">Secure construction inventory operations</p></div></main>;
 const allowed=page==='User Management'?user.role==='admin':true;
 const canCreate=(page==='Material Requisitions'&&(!isDemo||user.role==='admin'))||(page==='Goods Received'&&canStore)||(['Inventory','Buildings','Suppliers'].includes(page)&&canManage)||(page==='User Management'&&user.role==='admin');
 const current=rows.filter(r=>(page!=='Material Issues'||r.movement_type==='issued')&&Object.values(r).some(v=>String(v??'').toLowerCase().includes(query.toLowerCase())));
 const lowItems=materials.filter(m=>Number(m.stock)<=Number(m.min_stock));
 const categoryValues=Object.entries(materials.reduce((acc:Record<string,number>,m)=>{const k=String(m.category||'General');acc[k]=(acc[k]||0)+Number(m.stock||0)*Number(m.unit_cost||0);return acc;},{})).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const totalCategory=categoryValues.reduce((a,[,v])=>a+v,0)||1;
 const categoryColors=['#14b8a6','#3b82f6','#8b5cf6','#f59e0b','#94a3b8'];
 const ringSegments=categoryValues.reduce((acc:{stops:string[],offset:number},[,v],i)=>{const next=acc.offset+v/totalCategory*100;acc.stops.push(categoryColors[i]+' '+acc.offset+'% '+next+'%');acc.offset=next;return acc;},{stops:[],offset:0});
 const columns:Record<string,[string,string][]>={
  Inventory:[['sku','Stock Code'],['name','Material'],['category','Category'],['unit','Unit'],['stock','Available'],['min_stock','Minimum'],['unit_cost','Unit Cost']],
  'Goods Received':[['reference','GRN No.'],['material','Material'],['quantity','Quantity'],['supplier','Supplier'],['building','Building'],['created_by_name','Received By'],['created_at','Date']],
  'Material Requisitions':[['reference','Request No.'],['building','Building'],['requester','Requested By'],['purpose','Purpose'],['status','Status'],['created_at','Date']],
  'Material Issues':[['material','Material'],['quantity','Quantity Change'],['movement_type','Type'],['building','Building'],['performed_by_name','Processed By'],['created_at','Date']],
  Buildings:[['name','Building / Block'],['location','Location'],['created_at','Created']],
  Suppliers:[['name','Supplier'],['contact','Contact'],['phone','Phone']],
  'User Management':[['name','Name'],['email','Email'],['role','Role'],['enabled','Enabled'],['created_at','Created']]
 };
 function table(name:string,data:Row[],cols:[string,string][],controls=false){return <div className="table-wrap"><table><thead><tr>{cols.map(([k,v])=><th key={k}>{v}</th>)}{controls&&<th>Actions</th>}</tr></thead><tbody>{data.length?data.map((r,i)=><tr key={r.id||i}>{cols.map(([k])=><td key={k}>{k==='unit_cost'?naira(r[k]):k==='stock'||k==='quantity'||k==='min_stock'?fmt.format(Number(r[k])):k==='status'?<span className={'pill '+r[k]}>{r[k]}</span>:k==='enabled'?r[k]?'Yes':'No':String(r[k]??'—')}</td>)}{controls&&<td className="actions">{r.status==='pending'&&canManage&&<><button onClick={()=>action(r.id,'approve')} disabled={busy}>Approve</button><button className="danger" onClick={()=>action(r.id,'reject')} disabled={busy}>Reject</button></>}{r.status==='approved'&&canStore&&<button onClick={()=>action(r.id,'issue')} disabled={busy}>Issue stock</button>}</td>}</tr>):<tr><td colSpan={cols.length+(controls?1:0)} className="empty">No records found</td></tr>}</tbody></table></div>}
 return <div className="app"><aside className={mobile?'sidebar show':'sidebar'}><div className="brand"><div className="logo"><Boxes size={25}/></div><div><strong>ASOKORO ESTATE</strong><small>STORE MANAGEMENT</small></div></div><div className="tenant">WHITE DIAMOND PRIORITY DEVELOPMENT LTD</div><div className="nav-label">WORKSPACE</div><nav>{pages.filter(([n])=>n!=='User Management'||user.role==='admin').map(([n,Icon])=><button key={n} className={'nav-item '+(page===n?'active':'')} onClick={()=>navigate(n)}><Icon size={18}/><span>{n}</span></button>)}</nav><div className="sidebar-foot"><span className="avatar">{user.name.slice(0,1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.role}</small></div><button className="logout" title="Sign out" onClick={logout}><LogOut size={18}/></button></div></aside><div className="main"><header className="topbar"><button className="menu" onClick={()=>setMobile(!mobile)}><Menu size={21}/></button><span>Operations / <strong>{page}</strong></span><div className="topuser"><ShieldCheck size={18}/>{user.role.toUpperCase()}</div></header><main className="content">{isDemo&&<div className="toast demo-banner"><strong>DEMO MODE — SAMPLE DATA ONLY</strong><span>{user.role==='admin'?'Interactive sample operations. No live company records or D1 writes.':'Read-only preview. No live company records or database changes.'}</span>{user.role==='admin'&&<button type="button" title="Reset all demo changes" onClick={()=>{if(confirm('Reset all demonstration data to sample defaults?')){resetDemo();setMessage('Demo data reset');void refresh();}}}>Reset demo data</button>}</div>}<div className="pagehead"><div><p className="eyebrow">ASOKORO ESTATE • ABUJA</p><h1>{page}</h1><p className="subtitle">{page==='Dashboard'?'A real-time overview of your construction materials and operations.':'Manage and track estate construction records with full accountability.'}</p></div>{canCreate&&<button className="primary" onClick={open}><Plus size={17}/> {page==='Material Requisitions'?'New Requisition':page==='Goods Received'?'Record Receipt':'Add New'}</button>}</div>{error&&<div className="toast error">{error}<button onClick={()=>setError('')}>×</button></div>}{message&&<div className="toast success">{message}<button onClick={()=>setMessage('')}>×</button></div>}
 {page==='Dashboard'?<>
 <section className="hero-panel">
  <div className="hero-copy"><div className="hero-kicker"><span className="live-dot"/> PROJECT OPERATIONS OVERVIEW <span className="hero-separator">/</span> ASOKORO, ABUJA</div>
  <h2>Construction inventory,<br/><em>under control.</em></h2>
  <p>One connected workspace for material receipts, stock visibility, approvals and building-level accountability.</p>
  <div className="hero-actions"><button className="hero-primary" onClick={()=>navigate('Goods Received')}><Truck size={17}/> Record goods received</button><button className="hero-secondary" onClick={()=>navigate('Material Requisitions')}><ClipboardList size={17}/> View requisitions</button></div>
  </div>
  <div className="hero-visual" aria-hidden="true"><div className="hero-visual-grid"/><div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/><div className="visual-building b1"/><div className="visual-building b2"/><div className="visual-building b3"/><div className="visual-building b4"/><div className="visual-floor"/><div className="hero-visual-card"><Boxes size={19}/><div><strong>Inventory flow</strong><small>Live operations insight</small></div><span className="visual-online"/></div></div>
 </section>
 <div className="metrics">
 {[
 ['Total Materials',stats.materials,Package,'#0e9e91','Materials on register'],
 ['Stock Valuation',naira(stats.valuation),BarChart3,'#376ee6','Current book value'],
 ['Pending Requests',stats.pending,ClipboardList,'#b67822','Awaiting decision'],
 ['Low Stock Alerts',stats.low,AlertTriangle,'#d4545f','Requires attention']
 ].map(([name,val,Icon,tint,foot]:any)=><div className="metric" key={name}><div className="metric-top"><span>{name}</span><div className="metric-icon" style={{background:tint+'15',color:tint}}><Icon size={20}/></div></div><strong>{val??0}</strong><div className="metric-foot"><span className="metric-foot-dot" style={{background:tint}}/>{foot}</div></div>)}
 </div>
 <div className="insights-grid">
 <section className="panel insights-panel"><div className="section-title"><div><span className="section-overline">FINANCIAL VISIBILITY</span><h3>Inventory value by category</h3></div><div className="section-note">Calculated from stock × unit cost</div></div>
 {categoryValues.length?<div className="chart-flex"><div className="ring-chart" style={{background:'conic-gradient('+ringSegments.stops.join(',')+')'}}><div className="ring-hole"><small>Total stock value</small><strong>{naira(stats.valuation)}</strong></div></div><div className="chart-legend">{categoryValues.map(([category,value],i)=><div className="legend-entry" key={category}><span className="legend-swatch" style={{background:categoryColors[i]}}/><span className="legend-name">{category}</span><strong>{naira(value)}</strong></div>)}</div></div>:<div className="chart-empty">Register materials to see their value distribution.</div>}
 </section>
 <section className="panel insights-panel"><div className="section-title"><div><span className="section-overline">ATTENTION REQUIRED</span><h3>Stock health & alerts</h3></div><button className="section-link" onClick={()=>navigate('Inventory')}>Open inventory →</button></div><div className="stock-health"><div className="health-icon"><Package size={22}/></div><div><strong>{Math.max(0,materials.length-lowItems.length)} healthy</strong><span>of {materials.length} registered materials</span></div><span className="health-pct">{materials.length?Math.round((materials.length-lowItems.length)/materials.length*100):100}%</span></div>
 <div className="health-track"><div style={{width:(materials.length?Math.max(0,(materials.length-lowItems.length)/materials.length*100):100)+'%'}}/></div>
 <div className="alert-items">{lowItems.length?lowItems.slice(0,4).map(m=><div className="alert-line" key={m.id}><div className="alert-mark"><AlertTriangle size={15}/></div><div><strong>{m.name}</strong><span>{fmt.format(Number(m.stock))} {m.unit} remaining · Minimum {fmt.format(Number(m.min_stock))}</span></div><span className="pill pending">Low</span></div>):<div className="no-alert"><ShieldCheck size={28}/> All registered materials are above their minimum stock levels.</div>}</div>
 </section></div>
 <div className="insights-grid bottom-grid">
 <section className="panel insights-panel"><div className="section-title"><div><span className="section-overline">WORKFLOW MONITOR</span><h3>Recent requisitions</h3></div><button className="section-link" onClick={()=>navigate('Material Requisitions')}>View all →</button></div>
 <div className="activity-list">{requests.length?requests.slice(0,5).map(r=><div className="activity-item" key={r.id}><div className="activity-symbol"><ClipboardList size={17}/></div><div><strong>{r.reference}</strong><span>{r.building||'Building'} · {r.purpose||'Material request'}</span></div><span className={'pill '+r.status}>{r.status}</span></div>):<p className="hint">No requisitions recorded yet.</p>}</div>
 </section>
 <section className="panel insights-panel"><div className="section-title"><div><span className="section-overline">MATERIAL MOVEMENT</span><h3>Recent store activity</h3></div><button className="section-link" onClick={()=>navigate('Material Issues')}>Movement history →</button></div>
 <div className="activity-list">{activity.length?activity.slice(0,5).map(a=><div className="activity-item" key={a.id}><div className={'activity-symbol '+(Number(a.quantity)>0?'incoming':'outgoing')}>{Number(a.quantity)>0?<Truck size={17}/>:<Package size={17}/>}</div><div><strong>{a.material}</strong><span>{a.movement_type==='received'?'Stock received':'Material issued'} · {a.building||'Central store'}</span></div><strong className={Number(a.quantity)>0?'movement-positive':'movement-negative'}>{Number(a.quantity)>0?'+':''}{fmt.format(Number(a.quantity))}</strong></div>):<p className="hint">Stock movements appear here after receipts or issues.</p>}</div>
 </section></div>
 <section className="quick-ribbon"><div><strong>Ready for your next transaction?</strong><span>Keep site material movement accurate and traceable.</span></div><div className="quick-links">{['Inventory','Goods Received','Material Requisitions','Reports'].map(n=><button key={n} onClick={()=>navigate(n)}>{n}<span>↗</span></button>)}</div></section>
 </>:null}
 {page==='Reports'?<section className="panel"><h3>Excel-compatible reports</h3><p className="hint">Download CSV files for inventory balances, stock movements, goods received and building requisitions.</p><div className="report-grid">{[['Inventory Balances','materials'],['Goods Received','receipts'],['Material Movements','movements'],['Requisition History','requisitions'],['Building Register','buildings'],['Supplier Register','suppliers']].map(([label,route])=><a key={route} className="download" href={isDemo?'#':'/api/'+route+'?format=csv'} onClick={e=>{if(isDemo){e.preventDefault();exportDemo(route)}}} download={route+'.csv'}><Download size={19}/><span>{label}</span><small>CSV / Excel</small></a>)}</div></section>:null}
 {page==='Settings'?<section className="panel"><h3>Estate configuration</h3><div className="overview"><p>Company <strong>{title}</strong></p><p>Project <strong>Asokoro Estate</strong></p><p>Currency <strong>Nigerian Naira (NGN)</strong></p><p>Hosting <strong>Cloudflare Workers</strong></p><p>Database <strong>Cloudflare D1</strong></p></div><p className="hint">Administrator accounts control user provisioning. Additional configuration requires a controlled code or database migration.</p></section>:null}
 {routes[page]&&allowed?<section className="panel table-panel"><div className="table-head"><h3>{page==='Material Issues'?'Stock Movement Ledger':page+' Register'}</h3><div className="table-tools"><div className="search"><Search size={16}/><input placeholder="Search records..." value={query} onChange={e=>setQuery(e.target.value)}/></div><a className="download-btn" href={isDemo?'#':'/api/'+routes[page]+'?format=csv'} onClick={e=>{if(isDemo){e.preventDefault();exportDemo(routes[page]);}}} download><Download size={16}/> Export CSV</a></div></div>{table(page,current,columns[page]||[],page==='Material Requisitions')}</section>:null}
 </main></div>{modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="dialog"><div className="dialog-head"><div><p className="eyebrow">NEW TRANSACTION</p><h2>{page}</h2></div><button className="close" onClick={()=>setModal(false)}>×</button></div><form onSubmit={submit} className="form">{formFields()}{error&&<p className="error">{error}</p>}<div className="dialog-buttons"><button className="ghost" type="button" onClick={()=>setModal(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving...':'Save Record'}</button></div></form></div></div>}</div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
