import "./locale-fixture.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {customRow, quickAdd, escapeWizard} from "../scripts/wizard.mjs";
test("wizard produces compatible dice rows and validates input",()=>{
 const d={label:"烈焰斬",count:2,faces:6,bonus:3,type:"fire",aliases:"烈焰斬;Flame"};
 assert.equal(customRow(d,{fire:{}}),"烈焰斬 | 2d6 + 3 | fire | 烈焰斬;Flame");
 assert.equal(customRow({...d,bonus:-2,aliases:""},{fire:{}}),"烈焰斬 | 2d6 - 2 | fire | 烈焰斬");
 for(const patch of [{label:""},{count:0},{count:1.5},{faces:7},{bonus:0.5},{type:"bad"},{aliases:"a\nb"},{aliases:"；；"},{aliases:"??"},{label:"a|b"}])
  assert.throws(()=>customRow({...d,...patch},{fire:{}}));
 assert.equal(escapeWizard('<"&'),"&lt;&quot;&amp;");
});
test("wizard supports back, confirmation and cancel without saving",async()=>{
 globalThis.game={i18n:{localize:x=>x}};
 globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
 const queue=[["next","Flame"],["next","2"],["back","8"],["next","3"],["next","6"],["next","1"],["next","fire"],["next","Flame Power"]];
 globalThis.Dialog=class {constructor(data){this.data=data;}render(){
 const [button,value]=queue.shift();this.data.buttons[button].callback([{querySelector:()=>({value})}]);this.data.close();
 }};
 assert.equal(await quickAdd({fire:{label:"Fire"}}),"Flame | 3d6 + 1 | fire | Flame Power");
 globalThis.Dialog=class {constructor(data){this.data=data;}render(){this.data.close();}};
 assert.equal(await quickAdd({fire:{label:"Fire"}}),null);
});

test("the quick-add checkbox can persist a slot cost or leave old rows free",async()=>{
 globalThis.game={i18n:{localize:x=>x}};
 globalThis.ui={notifications:{error:message=>{throw Error(message);}}};
 for(const [paid,minSlotLevel,upcastDice,upcastFormula,suffix] of [
  [false,"2","1","2",""],[true,"1","0",""," | slot"],[true,"2","0",""," | slot | 2"],
  [true,"2","0","1d4"," | slot | 2 | 1d4"],[true,"2","1",""," | slot | 2 | 1d8"],
  [true,"2","1","2"," | slot | 2 | 1d8 + 2"]
 ]){
  const values=["Flame","2","8","3","fire","Flame Blade"];
  globalThis.Dialog=class {
   constructor(data){this.data=data;}
   render(){
    const value=values.shift();
    const toggle=new EventTarget(), fields={hidden:true,disabled:true};
    const form={querySelector:selector=>{
     if(selector.includes("fieldset"))return fields;
     if(selector.includes("consumeSlot"))return toggle;
     if(selector.includes("minSlotLevel"))return {value:minSlotLevel};
     if(selector.includes("upcastDice"))return {value:upcastDice};
     if(selector.includes("upcastFormula"))return {value:upcastFormula};
     return {value};
    }};
    if(!values.length){
     for(const name of ["consumeSlot","minSlotLevel","upcastDice","upcastFormula"]) assert.ok(this.data.content.includes(name));
     assert.match(this.data.content,/<fieldset\b(?=[^>]*\bhidden\b)(?=[^>]*\bdisabled\b)[^>]*>/);
     this.data.render([form]);
     for(const checked of [true,false,paid]){
      toggle.checked=checked;
      toggle.dispatchEvent(new Event("change"));
      assert.equal(fields.hidden,!checked);
      assert.equal(fields.disabled,!checked);
     }
    }
    this.data.buttons.next.callback([form]);
    this.data.close();
   }
  };
  assert.equal(await quickAdd({fire:{label:"Fire"}},()=>true),"Flame | 2d8 + 3 | fire | Flame Blade"+suffix);
 }
});

test("the wizard rejects invalid paid scaling fields and omits them when payment is off",()=>{
 const rider={label:"Flame",count:3,faces:8,type:"fire",aliases:"Flame",consumeSlot:true,minSlotLevel:2,upcastDice:1,upcastFormula:""};
 const validate=formula=>!formula.includes("broken");
 for(const invalid of [{minSlotLevel:0},{minSlotLevel:10},{minSlotLevel:2.5},{upcastDice:-1},{upcastDice:1.5},
   {upcastFormula:"1d8 | 3"},{upcastFormula:"broken"}]){
  assert.throws(()=>customRow({...rider,...invalid},{fire:{}},validate),undefined,JSON.stringify(invalid));
 }
 const free=customRow({...rider,consumeSlot:false,minSlotLevel:0,upcastFormula:"broken"},{fire:{}},validate);
 assert.equal(free,"Flame | 3d8 | fire | Flame");
});

test("invalid later field cannot trap wizard after going back",async()=>{
 const errors=[],titles=[];
 globalThis.game={i18n:{localize:x=>x}};
 globalThis.ui={notifications:{error:m=>errors.push(m)}};
 const queue=[["next","Flame"],["next","0"],["back","0"],["next","New Flame"],["next","2"],["next","6"],["next","0"],["next","fire"],["next","Flame"]];
 globalThis.Dialog=class {constructor(data){this.data=data;}render(){
  titles.push(this.data.title);const next=queue.shift();if(!next)throw Error("wizard stuck");
  const [button,value]=next;this.data.buttons[button].callback([{querySelector:()=>({value})}]);this.data.close();
 }};
 assert.equal(await quickAdd({fire:{label:"Fire"}}),"New Flame | 2d6 | fire | Flame");
 assert.equal(errors.length,1);assert.equal(queue.length,0);
});
