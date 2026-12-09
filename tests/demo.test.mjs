import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {demoRequest,resetDemo} from '../src/demo.ts';

const store = new Map();
Object.defineProperty(globalThis,'localStorage',{value:{
 getItem:(k)=>store.get(k)??null,
 setItem:(k,v)=>store.set(k,String(v)),
 removeItem:(k)=>store.delete(k)
},configurable:true});
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});

test('Goods Received selects registered inventory and increases balance exactly once', async()=>{
 resetDemo();
 const initial=(await demoRequest('materials')).rows;
 const cement=initial.find(m=>m.sku==='CEM-001');
 const qtyBefore=cement.stock;
 await demoRequest('receipts',{reference:'GRN-TEST-001',material_id:cement.id,quantity:35,unit_cost:9500,supplier_id:'ds1'});
 const updated=(await demoRequest('materials')).rows.find(m=>m.id===cement.id);
 assert.equal(updated.stock,qtyBefore+35);
 const rows=(await demoRequest('receipts')).rows;
 assert.equal(rows.find(r=>r.reference==='GRN-TEST-001').quantity,35);
 await assert.rejects(demoRequest('receipts',{reference:'GRN-TEST-001',material_id:cement.id,quantity:35,unit_cost:9500}),/unique/);
 assert.equal((await demoRequest('materials')).rows.find(m=>m.id===cement.id).stock,qtyBefore+35);
});

test('Requisitions do not reduce stock before approval and issuing', async()=>{
 resetDemo();
 const cement=(await demoRequest('materials')).rows.find(m=>m.sku==='CEM-001');
 await demoRequest('requisitions',{reference:'REQ-TEST-001',building_id:'db1',purpose:'Test foundation',lines:[{material_id:cement.id,quantity:20}]});
 const req=(await demoRequest('requisitions')).rows.find(r=>r.reference==='REQ-TEST-001');
 assert.equal(req.status,'pending');
 assert.equal((await demoRequest('materials')).rows.find(m=>m.id===cement.id).stock,240);
 await assert.rejects(demoRequest('requisitions/'+req.id+'/issue',{}),/Approve/);
 await demoRequest('requisitions/'+req.id+'/approve',{});
 assert.equal((await demoRequest('materials')).rows.find(m=>m.id===cement.id).stock,240);
 await demoRequest('requisitions/'+req.id+'/issue',{});
 assert.equal((await demoRequest('materials')).rows.find(m=>m.id===cement.id).stock,220);
 await assert.rejects(demoRequest('requisitions/'+req.id+'/issue',{}),/Approve/);
});

test('Insufficient stock blocks the entire material issue without altering stock',async()=>{
 resetDemo();
 const cement=(await demoRequest('materials')).rows.find(m=>m.sku==='CEM-001');
 await demoRequest('requisitions',{reference:'REQ-TEST-002',building_id:'db1',lines:[{material_id:cement.id,quantity:99999}]});
 const req=(await demoRequest('requisitions')).rows.find(r=>r.reference==='REQ-TEST-002');
 await demoRequest('requisitions/'+req.id+'/approve',{});
 await assert.rejects(demoRequest('requisitions/'+req.id+'/issue',{}),/Insufficient stock/);
 assert.equal((await demoRequest('materials')).rows.find(m=>m.id===cement.id).stock,240);
});
