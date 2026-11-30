import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextResearchStep} from '../../apps/document_workspace/static/overview.mjs';
test('next action follows actual saved progress rather than invented quality scores',()=>{
 assert.equal(nextResearchStep({active_documents:0,archived_documents:2}).view,'library');
 assert.equal(nextResearchStep({active_documents:2,notes:0}).view,'search');
 assert.equal(nextResearchStep({active_documents:2,notes:1,tables:0}).view,'tables');
 assert.equal(nextResearchStep({active_documents:1,notes:1,tables:0,reports:0}).view,'reports');
 assert.equal(nextResearchStep({active_documents:2,notes:1,tables:1,reports:1}).view,'reports');
});
