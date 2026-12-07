import "./locale-fixture.mjs";
import {afterEach, test} from "node:test";
import assert from "node:assert/strict";
import {consumptionWrapper} from "../scripts/consumption.mjs";

class Element {
 constructor(tag) { this.tag = tag; this.children = []; this.events = {}; }
 append(...nodes) {
  for (const node of nodes) { node.parent = this; this.children.push(node); }
 }
 replaceWith(node) {
  const index = this.parent.children.indexOf(this);
  this.parent.children[index] = node; node.parent = this.parent;
 }
 remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
 setAttribute() {}
 addEventListener(event, fn) { this.events[event] = fn; }
 querySelector(selector) {
  if (selector === ".optional-damage-panel") return this.children.find(e => e.className === "optional-damage-panel");
  return selector.includes("data-application-part") ? this : null;
 }
 change() { this.events.change({stopPropagation(){}}); }
}

const originals = new Map(["Hooks", "HTMLElement", "document", "CONFIG", "game", "Roll", "ui"].map(key =>
 [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
afterEach(() => {
 for (const [key, descriptor] of originals) {
  if (descriptor) Object.defineProperty(globalThis, key, descriptor);
  else delete globalThis[key];
 }
});

let fixtureId = 0;
async function setupDialog(settings, types) {
 const hooks = {};
 globalThis.Hooks = {once(){}, on(name, fn){ hooks[name] = fn; }};
 globalThis.HTMLElement = Element;
 globalThis.document = {createElement:tag => new Element(tag), createTextNode:text => ({text})};
 globalThis.CONFIG = {DND5E:{damageTypes:types, healingTypes:{}}};
 globalThis.game = {settings:{get:() => settings}, i18n:{localize:x => x}};
 globalThis.Roll = {validate:() => true};
 globalThis.ui = {notifications:{error:message => { throw Error(message); }}};
 await import(`../scripts/main.mjs?dialogFixture=${++fixtureId}`);
 return hooks;
}

test("damage dialog renders community labels, an AI fallback and unmodified custom damage",async()=>{
 const saved="獵人印記 | 1d6 | force\n家傳雷光 | 2d6 | force | Family Spark";
 const hooks=await setupDialog(saved,{force:{label:"Force"}});
 game.i18n.lang="en";
 game.i18n.translations={OptionalDamageCommunity:{
  damage:{title:"Choose extra damage"},preset:{name:{huntersMark:"Mark of the Hunt"}}
 }};
 const actor={items:[{id:"mark",type:"spell",name:"Hunter's Mark"},{id:"spark",type:"feat",name:"Family Spark"}]};
 const app={config:{subject:{actor},rolls:[{parts:["1d8"],options:{type:"slashing"}}]},rebuild(){},setPosition(){}};
 const root=new Element("root");
 hooks.renderDamageRollConfigurationDialog(app,root);
 const panel=root.children[0], rows=panel.children.filter(child=>child.tag==="label");
 assert.equal(panel.children[0].textContent,"Choose extra damage");
 assert.equal(rows.length,2);
 assert.match(rows[0].children[1].textContent,/Mark of the Hunt.*1d6.*Force/);
 assert.match(rows[1].children[1].textContent,/家傳雷光.*2d6.*Force/);
 assert.match(panel.children.at(-1).textContent,/AI/i);
 rows[0].children[0].checked=true;
 rows[0].children[0].change();
 assert.equal(app.config.rolls[1].options.flavor,"Mark of the Hunt");
 assert.deepEqual(app.config.rolls[1].parts,["1d6"]);
});

test('preset choice enables checkbox and changes damage without duplicating rolls',async()=>{
 const hooks=await setupDialog('神性狂怒 | preset:fury | radiant | Divine Fury',{radiant:{label:'Radiant'},necrotic:{label:'Necrotic'}});
 const actor={items:[{id:'f',type:'feat',name:'Divine Fury'},{type:'class',name:'Barbarian',system:{levels:3}}]};
 const app={config:{subject:{actor},rolls:[{parts:['1d8'],options:{type:'slashing'}}]},rebuild(){},setPosition(){}};
 const root=new Element('root');hooks.renderDamageRollConfigurationDialog(app,root);
 const panel=root.children[0],check=panel.children[1].children[0],select=panel.children.find(e=>e.tag==='select');
 assert.equal(check.disabled,true);select.value='1';select.change();assert.equal(check.disabled,false);
 check.checked=true;check.change();assert.equal(app.config.rolls[1].options.type,'necrotic');
 select.value='0';select.change();assert.equal(app.config.rolls.length,2);assert.equal(app.config.rolls[1].options.type,'radiant');
 select.value='';select.change();assert.equal(check.disabled,true);assert.equal(app.config.rolls.length,1);
});

test('cleric checkboxes are immediately enabled and switch both directions',async()=>{
 const hooks=await setupDialog('神聖打擊 | preset:divineStrike | radiant | Blessed Strikes\n強力施法（牧師） | preset:clericPotent | inherit | Blessed Strikes',{radiant:{label:'Radiant'},necrotic:{label:'Necrotic'}});
 const actor={items:[{id:'f',type:'feat',name:'Blessed Strikes'},{type:'class',name:'Cleric',system:{levels:7}}],system:{abilities:{wis:{mod:3}}}};
 const app={config:{subject:{actor},rolls:[{parts:['1d8'],options:{type:'slashing'}}]},rebuild(){},setPosition(){}};
 const root=new Element('root');hooks.renderDamageRollConfigurationDialog(app,root);
 const checks=root.children[0].children.filter(e=>e.tag==='label').map(e=>e.children[0]);
 assert.equal(checks.length,2);assert.ok(checks.every(c=>!c.disabled));
 checks[0].checked=true;checks[0].change();
 checks[1].checked=true;checks[1].change();
 assert.equal(checks[0].checked,false);assert.equal(checks[0].disabled,false);
 assert.equal(app.config.rolls[1].parts[0],"3");
 checks[0].checked=true;checks[0].change();
 assert.equal(checks[1].checked,false);assert.equal(checks[1].disabled,false);
 assert.equal(app.config.rolls[1].parts[0],"1d8");assert.equal(app.config.rolls.length,2);
});

test('hit dice UI shows remaining dice, disables unaffordable choices and shares the budget',async()=>{
 const hooks=await setupDialog('魔焰專家 | preset:spellfire | radiant | Spellfire Adept\n塑能增幅 | preset:fueled | inherit | Fueled Evocation',{radiant:{label:'Radiant'}});
 const actor={isOwner:true,items:[
  {id:'s',type:'feat',name:'Spellfire Adept'},{id:'f',type:'feat',name:'Fueled Evocation'},
  {id:'spell',type:'spell',system:{level:1}},
  {id:'c',isOwner:true,type:'class',name:'Wizard',system:{levels:1,hd:{denomination:"d6",max:1,spent:0}}}
 ]};
 const app={config:{subject:{actor,item:{id:'spell'}},rolls:[{parts:['1d8'],options:{type:'radiant'}}]},rebuild(){},setPosition(){}};
 const root=new Element('root');hooks.renderDamageRollConfigurationDialog(app,root);
 const panel=root.children[0],checks=panel.children.filter(e=>e.tag==='label').map(e=>e.children[0]),selects=panel.children.filter(e=>e.tag==='select');
 assert.equal(checks.length,2);assert.ok(checks.every(c=>c.disabled));
 assert.match(selects[0].children[1].textContent,/剩餘 1\/1/);
 assert.equal(selects[0].children[2].disabled,true);
 selects[0].value='0';selects[0].change();selects[1].value='0';selects[1].change();
 assert.ok(checks.every(c=>!c.disabled));
 checks[0].checked=true;checks[0].change();assert.equal(checks[1].disabled,true);
 assert.equal(app.config.rolls[1].options.optionalDamageResources[0].cost,1);
 checks[0].checked=false;checks[0].change();assert.equal(checks[1].disabled,false);
 selects[1].value='1';selects[1].change();assert.equal(checks[1].disabled,true);
 assert.equal(app.config.rolls.length,1);
});
test('harm variants switch both directions and carry distinct resource requests',async()=>{
 const hooks=await setupDialog('奪命之手 | preset:harm | necrotic | Hand of Harm',{radiant:{label:'Radiant'},necrotic:{label:'Necrotic'}});
 const actor={items:[
 {id:"harm",type:"feat",name:"Hand of Harm"},
 {id:"ki",isOwner:true,type:"feat",name:"Ki",system:{uses:{max:11,spent:0}}},
 {id:"flurry",isOwner:true,type:"feat",name:"Flurry of Healing and Harm",system:{uses:{max:3,spent:0}}},
 {type:"class",name:"Monk",system:{levels:11}}],system:{abilities:{wis:{mod:3}}}};
 const app={config:{subject:{actor},rolls:[{parts:['1d8'],options:{type:'slashing'}}]},rebuild(){},setPosition(){}};
 const root=new Element('root');hooks.renderDamageRollConfigurationDialog(app,root);
 const checks=root.children[0].children.filter(e=>e.tag==='label').map(e=>e.children[0]);
 assert.equal(checks.length,2);assert.ok(checks.every(c=>!c.disabled));
 checks[0].checked=true;checks[0].change();
 checks[1].checked=true;checks[1].change();
 assert.equal(checks[0].checked,false);assert.equal(checks[0].disabled,false);
 assert.equal(app.config.rolls[1].options.optionalDamageResources[0].itemId,"flurry");
 checks[0].checked=true;checks[0].change();
 assert.equal(checks[1].checked,false);assert.equal(checks[1].disabled,false);
 assert.equal(app.config.rolls[1].options.optionalDamageResources[0].itemId,"ki");assert.equal(app.config.rolls.length,2);
});

test('resource change on rerender clears the checkbox and actual extra roll together',async()=>{
 const hooks=await setupDialog('魔焰專家 | preset:spellfire | radiant | Spellfire Adept\n塑能增幅 | preset:fueled | inherit | Fueled Evocation',{radiant:{label:'Radiant'}});
 const actor={isOwner:true,items:[
  {id:'s',type:'feat',name:'Spellfire Adept'},{id:'f',type:'feat',name:'Fueled Evocation'},
  {id:'spell',type:'spell',system:{level:1}},
  {id:'c',isOwner:true,type:'class',name:'Wizard',system:{levels:1,hd:{denomination:"d6",max:1,spent:0}}}
 ]};
 const app={config:{subject:{actor,item:{id:'spell'}},rolls:[{parts:['1d8'],options:{type:'radiant'}}]},rebuild(){},setPosition(){}};
 const root=new Element('root');hooks.renderDamageRollConfigurationDialog(app,root);
 const panel=root.children[0],checks=panel.children.filter(e=>e.tag==='label').map(e=>e.children[0]),selects=panel.children.filter(e=>e.tag==='select');

 selects[0].value='0';selects[0].change();checks[0].checked=true;checks[0].change();
 assert.equal(app.config.rolls.length,2);
 actor.items.find(i=>i.id==="c").system.hd.spent=1;
 const root2=new Element("root");hooks.renderDamageRollConfigurationDialog(app,root2);
 const after=root2.children[0].children.filter(e=>e.tag==="label").map(e=>e.children[0]);
 assert.equal(after[0].checked,false);assert.equal(after[0].disabled,true);
 assert.equal(app.config.rolls.length,1);
});
test("a custom damage slot picker reserves the selected pool without changing its damage formula",async()=>{
 const saved="閃耀斬 | shining | radiant | Shining Smite\nSigil | 1d4 + 2 | radiant | Sigil | slot";
 const hooks=await setupDialog(saved,{radiant:{label:"Radiant"}});
 const sword={id:"sword",type:"weapon",system:{type:{value:"martialM"}}};
 const actor={isOwner:true,items:[sword,{id:"s",name:"Shining Smite",type:"spell"},{id:"ink",name:"Sigil",type:"feat"}],
  system:{spells:{spell2:{max:1,value:1},pact:{max:1,value:1,level:4}}}};
 const subject={type:"attack",item:sword,actor,attack:{type:{value:"melee",classification:"weapon"}}};
 const config={subject,rolls:[{parts:["1d8"],options:{type:"slashing"}}]};
 const root=new Element("root");
 hooks.renderDamageRollConfigurationDialog({config,rebuild(){},setPosition(){}},root);
 const panel=root.children[0];
 const [shining,custom]=panel.children.filter(e=>e.tag==="label").map(row=>row.children[0]);
 const customSlots=panel.children.filter(e=>e.tag==="div")[1].children[0];
 shining.checked=true;shining.change();
 assert.ok(custom.disabled);
 assert.equal(customSlots.disabled,false);
 customSlots.value="pact";customSlots.change();
 assert.equal(custom.disabled,false);
 custom.checked=true;custom.change();
 assert.deepEqual(config.rolls.slice(1).map(r=>r.parts),[["2d6"],["1d4 + 2"]]);
 assert.deepEqual(config.rolls.slice(1).map(r=>r.options.optionalDamageSlot.key),["spell2","pact"]);
 custom.checked=false;custom.change();
 assert.equal(config.rolls.length,2);
 assert.equal(actor.system.spells.pact.value,1);
});

test("the damage dialog recomputes custom dice on high to low slot changes, including repeated partial renders",async()=>{
 const hooks=await setupDialog("Sigil | 3d8 | radiant | Sigil | slot | 2 | 1d8",{radiant:{label:"Radiant"}});
 const actor={isOwner:true,items:[{id:"ink",name:"Sigil",type:"feat"}],system:{spells:{
  spell1:{max:2,value:2},spell2:{max:2,value:2},spell3:{max:2,value:2},pact:{max:2,value:2,level:5}
 }}};
 const app={config:{subject:{actor},rolls:[{parts:["1d8"],options:{type:"slashing"}}]},rebuild(){},setPosition(){}};
 const root=new Element("root"),render=()=>hooks.renderDamageRollConfigurationDialog(app,root);
 const row=()=>root.children[0].children.find(node=>node.tag==="label");
 const selector=()=>root.children[0].children.find(node=>node.tag==="div").children[0];
 render();
 assert.deepEqual(selector().children.map(opt=>opt.value),["spell2","spell3","pact"]);
 row().children[0].checked=true; row().children[0].change();
 for(const [slot,formula] of [["pact","6d8"],["spell2","3d8"],["spell3","4d8"],["pact","6d8"]]){
  const select=selector();select.value=slot;select.change();
  for(let i=0;i<2;i++){
   render();
   assert.equal(root.children.length,1);
   assert.equal(app.config.rolls.length,2);
   assert.ok(row().children[1].textContent.includes(formula),row().children[1].textContent);
   assert.deepEqual(app.config.rolls[1].parts,[formula]);
   assert.equal(app.config.rolls[1].options.optionalDamageSlot.key,slot);
  }
 }
 assert.deepEqual([actor.system.spells.spell2.value,actor.system.spells.pact.value],[2,2]);
});

test("choosing a paladin smite replaces the other in either direction and charges only the final choice", async () => {
 const saved="至聖斬 | divine | radiant | Divine Smite\n閃耀斬 | shining | radiant | Shining Smite";
 const hooks=await setupDialog(saved,{radiant:{label:"Radiant"}});
 const sword={id:"sword",type:"weapon",name:"Longsword",system:{type:{value:"martialM"}}};
 const actor={isOwner:true,uuid:"Actor.Paladin",items:[sword,
  {id:"d",name:"Divine Smite",type:"spell"}, {id:"s",name:"Shining Smite",type:"spell"}],
  system:{spells:{spell1:{max:1,value:1},spell2:{max:1,value:1}}},
  async update(changes){ for(const [path,value] of Object.entries(changes)) this.system.spells[path.split(".")[2]].value=value; }
 };
 const subject={type:"attack",item:sword,actor,attack:{type:{value:"melee",classification:"weapon"}},actionType:"mwak"};
 const config={subject,attackMode:"oneHanded",rolls:[{parts:["1d8"],options:{type:"slashing"}}]};
 const root=new Element("root");
 hooks.renderDamageRollConfigurationDialog({config,rebuild(){},setPosition(){}},root);
 const rows=root.children[0].children.filter(e=>e.tag==="label");
 assert.equal(rows.length,2);
 const boxes=rows.map(row=>row.children[0]);
 for(const [index,expected] of [[0,"divine"],[1,"shining"],[0,"divine"],[1,"shining"]]){
   const box=boxes[index];
   assert.equal(box.disabled,false);
   box.checked=true; box.change();
   assert.equal(boxes[1-index].checked,false);
   assert.equal(config.rolls.length,2);
   assert.equal(config.rolls[1].options.optionalDamageSlot.kind,expected);
   assert.deepEqual([actor.system.spells.spell1.value,actor.system.spells.spell2.value],[1,1]);
 }
 await consumptionWrapper(async()=>{})(config.rolls,config);
 assert.deepEqual([actor.system.spells.spell1.value,actor.system.spells.spell2.value],[1,0]);
});

test("both smites reserve one shared pact slot and a divine smite with inherited type can switch slots", async () => {
 const hooks = await setupDialog("至聖斬 | divine | inherit | Divine Smite\n魔能重斬 | eldritch | force | Eldritch Smite", {force:{label:"Force"}});
 const actor = {isOwner:true, items:[
  {id:"d", type:"spell", name:"Divine Smite"}, {id:"e", type:"feat", name:"Eldritch Smite"}
 ], system:{spells:{spell1:{value:1, max:1}, pact:{level:3, value:1, max:1}}}};
 const app = {config:{subject:{actor}, rolls:[{parts:["1d8"], options:{type:"slashing"}}]}, rebuild(){}, setPosition(){}};
 const root = new Element("root");
 const render = () => hooks.renderDamageRollConfigurationDialog(app,root);
 render();
 const rows = () => root.children[0].children.filter(e => e.tag === "label").map(e => e.children[0]);
 const controls = root.children[0].children.filter(e => e.tag === "div");
 const divineSlots = controls[0].children[0], target = controls[0].children[1].children[0];
 divineSlots.value = "pact"; divineSlots.change();
 rows()[1].checked = true; rows()[1].change();
 assert.equal(rows()[0].disabled, true);
 assert.equal(divineSlots.disabled, false);
 assert.equal(divineSlots.children[1].disabled, true);
 divineSlots.value = "spell1"; divineSlots.change();
 rows()[0].checked = true; rows()[0].change();
 target.checked = true; target.change();
 assert.equal(app.config.rolls.length,3);
 assert.equal(app.config.rolls[1].options.type,"slashing");
 assert.deepEqual(app.config.rolls[1].parts, ["3d8"]);
 actor.system.spells.pact.value = 0;
 render(); // Foundry rerendered only its formulas part; the existing panel is still attached.
 assert.equal(root.children.length,1);
 assert.equal(rows()[0].checked,true);
 assert.equal(rows()[1].checked,false);
 assert.equal(rows()[1].disabled,true);
 assert.equal(app.config.rolls.length,2);
 assert.equal(app.config.rolls[1].options.optionalDamageSlot.key, "spell1");
 actor.system.spells.pact.value = 1;
 render();
 assert.equal(rows()[1].disabled,false);
 assert.equal(rows()[1].checked,false);
});

test("a used or restored Giant Ancestry charge is reflected on a partial render", async () => {
 const hooks = await setupDialog("火之燃燒 | 1d10 | fire | Giant Ancestry (Fire)", {fire:{label:"Fire"}});
 const fire = {id:"fire", name:"Giant Ancestry (Fire)", type:"feat", isOwner:true, system:{uses:{spent:0,max:1}}};
 const app = {config:{subject:{actor:{items:[fire]}},rolls:[{parts:["1d8"],options:{type:"fire"}}]},rebuild(){},setPosition(){}};
 const root = new Element("root");
 const render = () => hooks.renderDamageRollConfigurationDialog(app,root);
 const check = () => root.children[0].children.find(e => e.tag === "label").children[0];
 render(); check().checked = true; check().change();
 assert.equal(app.config.rolls.length,2);
 fire.system.uses.spent = 1; render();
 assert.equal(check().disabled,true); assert.equal(check().checked,false);
 assert.equal(app.config.rolls.length,1);
 fire.system.uses.spent = 0; render();
 assert.equal(check().disabled,false); assert.equal(check().checked,false);
 assert.equal(root.children.length,1);
});

test("Savage Attacks can be selected before pressing the final critical button", async () => {
 const hooks = await setupDialog("野蠻攻擊 | preset:savage | inherit | Savage Attacks", {});
 const app = {config:{subject:{actor:{items:[{id:"s",type:"feat",name:"Savage Attacks"}]}}, rolls:[{parts:["1d8"],options:{type:"slashing"}}]},rebuild(){},setPosition(){}};
 const root = new Element("root");
 hooks.renderDamageRollConfigurationDialog(app,root);
 const controls = root.children[0].children;
 const select = controls.find(e=>e.tag==="select"), check = controls.find(e=>e.tag==="label").children[0];
 select.value="2"; select.change();
 assert.equal(check.disabled,false);
 check.checked=true; check.change(); assert.equal(app.config.rolls.length,2);
 app.config.critical={allow:false}; hooks.renderDamageRollConfigurationDialog(app,root);
 assert.equal(app.config.rolls.length,1);
});

test("a greataxe uses one d12; the transferred Savage effect disables selection and blocks a pending copy", async () => {
 const hooks = await setupDialog("野蠻攻擊 | preset:savage | inherit | 野蠻攻擊;Savage Attacks", {});
 const feat = {id:"s", type:"feat", name:"野蠻攻擊", uuid:"Actor.h.Item.s"};
 const axe = {id:"axe", type:"weapon", name:"巨斧"};
 const effect = {name:"Savage Attacks", parent:feat, transfer:true,
  changes:[{key:"flags.dnd5e.meleeCriticalDamageDice", mode:2, value:"1"}]};
 const actor = {items:[feat,axe], appliedEffects:[effect], flags:{dnd5e:{meleeCriticalDamageDice:1}}};
 const config = {subject:{type:"attack",item:axe,actor,getActionType:()=>"mwak",damage:{includeBase:true}},
  rolls:[{base:true, parts:["1d12","4"], options:{type:"slashing",critical:{bonusDice:1}}}]};
 const app = {config,rebuild(){},setPosition(){}}, root = new Element("root");
 const render = () => hooks.renderDamageRollConfigurationDialog(app,root);
 const check = () => root.children[0].children.find(e=>e.tag==="label").children[0];
 render();
 assert.equal(check().disabled,true);
 assert.equal(config.rolls.length,1);
 assert.ok(!root.children[0].children.some(e=>e.tag==="select"));
 effect.disabled = true;
 config.rolls[0].options.critical.bonusDice = 0;
 render();
 assert.equal(check().disabled,false);
 check().checked = true; check().change();
 assert.deepEqual(config.rolls[1].parts,["1d12"]);
 assert.equal(config.rolls[1].options.optionalDamageSavage,"s");
 effect.disabled = false;
 config.rolls[0].options.critical.bonusDice = 1;
 const finalRolls = config.rolls.map(r=>({options:{...r.options,isCritical:true}}));
 hooks["dnd5e.postDamageRollConfiguration"](finalRolls,config);
 assert.equal(finalRolls.length,1);
 render();
 assert.equal(check().disabled,true);
 assert.equal(config.rolls.length,1);
});
