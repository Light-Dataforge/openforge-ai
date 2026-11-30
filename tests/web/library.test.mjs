import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterDocuments} from '../../apps/document_workspace/static/library.mjs';
const docs=[
 {id:'a',name:'Café policy.pdf',format:'pdf',tags:['Reviewed'],starred:true,archived:false,created_at:'2026-11-01'},
 {id:'b',name:'Meeting notes.txt',format:'txt',tags:['draft'],starred:false,archived:false,created_at:'2026-11-02'},
 {id:'c',name:'Old policy.docx',format:'docx',tags:['Reviewed'],starred:true,archived:true,created_at:'2026-10-01'}
];
test('active library excludes archives and combines name tag and favorite filters',()=>{
 assert.deepEqual(filterDocuments(docs,{archive:'active',query:'CAFÉ REVIEWED',starred:true}).map(d=>d.id),['a']);
 assert.deepEqual(filterDocuments(docs,{archive:'active',format:'txt',tag:'draft'}).map(d=>d.id),['b']);
 assert.deepEqual(filterDocuments(docs,{archive:'active',query:'nonexistent'}),[]);
});
test('archive and all filters include the intended documents only',()=>{
 assert.deepEqual(filterDocuments(docs,{archive:'archived'}).map(d=>d.id),['c']);
 assert.equal(filterDocuments(docs,{archive:'all'}).length,3);
});
test('sorting preserves caller order and can put favorites first',()=>{
 const before=docs.map(d=>d.id);
 assert.deepEqual(filterDocuments(docs,{archive:'active',sort:'newest'}).map(d=>d.id),['b','a']);
 assert.deepEqual(filterDocuments(docs,{archive:'active',sort:'favorites'}).map(d=>d.id),['a','b']);
 assert.deepEqual(docs.map(d=>d.id),before);
});
