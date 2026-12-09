import {useState} from 'react';
import {BookOpen,PackagePlus,ClipboardList,CheckCircle2,PackageMinus,ChartNoAxesCombined,ChevronLeft,ChevronRight,ShieldCheck,AlertTriangle,Lightbulb} from 'lucide-react';
const steps=[
{title:'Register materials',who:'Administrator / Manager',what:'Create each material once in Inventory with a unique stock code, category, unit of measure, cost and minimum threshold. Registration alone never adds stock.',status:'Material registered',Icon:PackagePlus},
{title:'Receive goods',who:'Storekeeper / Manager',what:'Open Goods Received, select an existing inventory item, enter a unique GRN reference and the quantity accepted. Save to increase stock and record the receipt.',status:'Stock received',Icon:PackagePlus},
{title:'Request materials',who:'Site engineer / Authorised staff',what:'Choose the destination building and add the quantities needed. Submit a material requisition. No stock changes at this stage.',status:'Pending approval',Icon:ClipboardList},
{title:'Approve request',who:'Manager / Administrator',what:'Review the materials, building, purpose and current availability. Approve or reject the request. Approval authorizes issue but does not deduct stock.',status:'Approved / Rejected',Icon:CheckCircle2},
{title:'Issue & reconcile',who:'Storekeeper / Manager',what:'Issue approved quantities to the building. Stock decreases exactly once, movement history updates, and any stock shortage blocks the issue.',status:'Issued and recorded',Icon:PackageMinus},
{title:'Monitor & report',who:'Management / Authorised team',what:'Review dashboard alerts, stock movements, building consumption and downloadable CSV reports. Investigate discrepancies between physical counts and recorded balances.',status:'Audited operations',Icon:ChartNoAxesCombined}
];
const faqs=[
['Why is inventory higher than Goods Received?','Inventory represents current stock, not just receipts. Your demo began with sample opening quantities. In production, opening balances and any adjustments must be documented alongside GRNs and material issues.'],
['Does a requisition reduce stock?','No. Only issuing an approved requisition reduces stock. Approval by itself does not alter the available quantity.'],
['What happens if the requested quantity is unavailable?','The system blocks issuance when stock is insufficient. Receive more materials or revise the request through the authorised process.'],
['Can demo users change real inventory?','No. Demo mode uses browser-only sample data. Your real Cloudflare D1 records are separate.'],
['How do I increase the quantity of an existing material?','Open Goods Received, choose the existing inventory item, specify the accepted quantity and save the GRN. Do not add the same receipt twice.']
];
export default function Guide({navigate}:{navigate:(page:string)=>void}){
 const [step,setStep]=useState(0);
 const [expanded,setExpanded]=useState<number|null>(0);
 const selected=steps[step],Icon=selected.Icon;
 return <div className="guide-page">
  <section className="guide-hero">
    <div className="guide-eyebrow"><BookOpen size={17}/> OPERATIONS HANDBOOK</div>
    <h2>How the work flows</h2><p>A practical, step-by-step guide to receiving, approving and issuing construction materials across Asokoro Estate.</p>
    <div className="guide-hero-footer"><span><ShieldCheck size={16}/> Role-based approvals</span><span><CheckCircle2 size={16}/> Traceable stock movements</span></div>
  </section>
  <section className="guide-stage-panel">
    <div className="guide-head"><div><span className="section-overline">MATERIAL CONTROL LIFECYCLE</span><h3>Six steps. One accountable workflow.</h3></div><span className="guide-count">STEP {step+1} OF {steps.length}</span></div>
    <div className="guide-timeline" aria-label="Workflow stages">{steps.map((s,i)=>{const S=s.Icon;return <button key={s.title} className={'guide-stage '+(step===i?'selected ':'')+(i<step?'completed':'')} onClick={()=>setStep(i)} aria-current={step===i?'step':undefined}><span className="guide-stage-icon"><S size={18}/></span><span className="guide-stage-label">{s.title}</span></button>})}</div>
    <div className="guide-current">
      <div className="guide-current-icon"><Icon size={29}/></div>
      <div className="guide-current-copy"><span className="section-overline">STEP {step+1} · {selected.status}</span><h3>{selected.title}</h3><p className="guide-owner">{selected.who}</p><p>{selected.what}</p></div>
      <div className="guide-controls"><button disabled={step===0} onClick={()=>setStep(v=>Math.max(0,v-1))} aria-label="Previous guide step"><ChevronLeft size={18}/></button><button disabled={step===steps.length-1} onClick={()=>setStep(v=>Math.min(steps.length-1,v+1))} aria-label="Next guide step"><ChevronRight size={18}/></button></div>
    </div>
  </section>
  <div className="guide-columns"><section className="panel guide-info"><div className="section-title"><div><span className="section-overline">RESPONSIBILITIES</span><h3>Who does what</h3></div></div><div className="guide-roles">{[['Administrator','Sets up inventory, buildings, suppliers and users. Oversees approvals.'],['Manager','Reviews and authorises requisitions and supervises material control.'],['Storekeeper','Records goods received and issues approved material quantities.'],['Viewer / Site team','Reviews accessible records. Requests can be submitted where permitted.']].map(([title,detail])=><div key={title}><strong>{title}</strong><p>{detail}</p></div>)}</div></section>
  <section className="panel guide-info"><div className="section-title"><div><span className="section-overline">STOCK ACCOUNTABILITY</span><h3>Understanding inventory</h3></div></div><div className="guide-equation"><div><span>Opening stock</span><strong>200</strong></div><b>+</b><div><span>Goods received</span><strong>250</strong></div><b>−</b><div><span>Materials issued</span><strong>50</strong></div><b>=</b><div className="guide-answer"><span>Closing balance</span><strong>400</strong></div></div><div className="guide-note"><Lightbulb size={19}/><span>Registering a material does not create stock. A GRN increases it; an approved material issue decreases it.</span></div><button className="guide-action" onClick={()=>navigate('Goods Received')}>Go to Goods Received <ChevronRight size={16}/></button></section></div>
  <section className="panel guide-info guide-faq"><div className="section-title"><div><span className="section-overline">HELP CENTRE</span><h3>Frequently asked questions</h3></div></div>{faqs.map(([q,a],i)=><div className="guide-faq-item" key={q}><button aria-expanded={expanded===i} onClick={()=>setExpanded(expanded===i?null:i)}>{q}<ChevronRight size={18} className={expanded===i?'rotated':''}/></button>{expanded===i&&<p>{a}</p>}</div>)}</section>
  <p className="guide-disclaimer"><AlertTriangle size={16}/> This guide explains the current core workflow. Production use requires verified D1 configuration, access controls, backups and a physical inventory reconciliation procedure.</p>
 </div>
}