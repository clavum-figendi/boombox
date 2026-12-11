import test from 'node:test';
import assert from 'node:assert/strict';
import {History} from '../web/js/history.js';

test('undo and redo walk discrete states; a new edit discards the redo branch',()=>{
 const h=new History();h.reset('a');
 assert.equal(h.canUndo,false);assert.equal(h.undo(),null);assert.equal(h.redo(),null);
 assert.equal(h.record('b',0,false),true);assert.equal(h.record('b',1,false),false);h.record('c',2,false);
 assert.equal(h.undo(),'b');assert.equal(h.undo(),'a');assert.equal(h.undo(),null);assert.equal(h.canRedo,true);
 assert.equal(h.redo(),'b');h.record('d',3,false);
 assert.equal(h.canRedo,false);assert.equal(h.undo(),'b');assert.equal(h.redo(),'d');
});

test('a slider drag coalesces into one step, but never into a neighbouring click or a later drag',()=>{
 const h=new History({coalesceMs:500});h.reset('start');
 for(let i=1;i<=20;i++)h.record('drag'+i,i*100);          // continuous drag: one step
 h.record('click',2050,false);                             // immediate discrete action
 h.record('second1',2100);h.record('second2',2200);        // a drag right after the click
 h.record('late',5000);                                    // a separate drag after a pause
 assert.equal(h.undo(),'second2');assert.equal(h.undo(),'click');assert.equal(h.undo(),'drag20');assert.equal(h.undo(),'start');assert.equal(h.undo(),null);
});

test('undo restarts coalescing, the stack is bounded and reset forgets everything',()=>{
 const h=new History({limit:3});h.reset('0');
 h.record('1',0);assert.equal(h.undo(),'0');h.record('2',10);
 assert.equal(h.undo(),'0','an edit straight after undo must be its own step');
 for(let i=1;i<=10;i++)h.record(String(i),i,false);
 const seen=[];for(let s;(s=h.undo())!==null;)seen.push(s);
 assert.deepEqual(seen,['9','8','7']);
 h.reset('fresh');assert.equal(h.canUndo,false);assert.equal(h.canRedo,false);
 h.record('next',0,false);assert.equal(h.undo(),'fresh');
});
