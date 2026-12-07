import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ID, DEFAULTS, PRESETS, parseOptions, availableOptions, replaceExtras, migrateOptions} from '../scripts/options.mjs';
import {spellSlots, smiteFormula} from '../scripts/smite.mjs';
import {consumptionWrapper} from '../scripts/consumption.mjs';
import {markExistingDamage} from '../scripts/settings.mjs';
const entries = parseOptions(DEFAULTS,{force:{},radiant:{},psychic:{},lightning:{},fire:{},cold:{},necrotic:{},lightning:{}},s=>/^\d+d\d+$/.test(s));
function setup() {
  const items = new Map([
    ['d',{id:'d',name:'Divine Smite',type:'spell'}],
    ['e',{id:'e',name:'Eldritch Smite',type:'feat'}],
    ['f',{id:'f',name:'Giant Ancestry (Fire)',type:'feat',isOwner:true,system:{uses:{max:3,spent:0}}}]
  ]);
  items[Symbol.iterator] = items.values.bind(items);
  const actor = {uuid:'Actor.smite',isOwner:true,items,system:{spells:{
    spell1:{max:4,value:2},spell3:{max:2,value:1},spell9:{max:1,value:1},pact:{max:2,value:2,level:3}
  }}, async update(changes) {
    for (const [path,value] of Object.entries(changes)) this.system.spells[path.split('.')[2]].value=value;
    return this;
  }, async updateEmbeddedDocuments(type,changes) {
    changes.forEach(c=>items.get(c._id).system.uses.spent=c['system.uses.spent']); return changes;
  }};
  const config={subject:{actor},rolls:[{parts:['1d8'],options:{type:'slashing'}}]};
  return {actor,config};
}
function selected(actor,config,kinds) {
  const list=availableOptions(entries,actor).filter(e=>kinds.includes(e.smite));
  replaceExtras(config,list,new Set(list.map((_,i)=>i)));
  return config.rolls;
}

const attack = (value, classification="weapon") => ({
  type:"attack", attack:{type:{value,classification}},
  actionType:(value==="melee"?"m":"r")+(classification==="spell"?"sak":"wak")
});

function shiningFixture() {
  const {actor,config}=setup();
  const shining={id:"shining",name:"閃耀斬",type:"spell",system:{identifier:"shining-smite",level:2}};
  const sword={id:"sword",name:"Longsword",type:"weapon",system:{type:{value:"martialM"}}};
  const fist={id:"fist",name:"Unarmed Strike",type:"weapon",system:{identifier:"unarmed-strike",type:{value:"natural"}}};
  const bow={id:"bow",name:"Longbow",type:"weapon",system:{type:{value:"martialR"}}};
  const spell={id:"touch",name:"Inflict Wounds",type:"spell",system:{level:1}};
  for(const item of [shining,sword,fist,bow,spell]) actor.items.set(item.id,item);
  actor.system.spells.spell2={max:2,value:1};
  const find=(source,activity,mode)=>availableOptions(entries,actor,source,activity,mode).find(e=>e.smite==="shining");
  return {actor,config,shining,find};
}

test("Shining Smite requires an owned spell and a melee weapon or unarmed attack, and suppresses duplicate damage",()=>{
  const {actor,shining,find}=shiningFixture();
  const melee=attack("melee");
  for(const name of ["Shining Smite","閃耀斬","闪耀斩","閃耀斬 Shining Smite"]){
    Object.assign(shining,{name,system:{level:2}});
    assert.ok(find("sword",melee,"oneHanded"),name);
  }
  Object.assign(shining,{name:"Renamed by the GM",system:{identifier:"shining-smite",level:2}});
  assert.ok(find("fist",melee));
  actor.items.set("fist-feat",{id:"fist-feat",name:"Unarmed Strike",type:"feat",system:{identifier:"unarmed-strike"}});
  assert.ok(find("fist-feat",attack("melee","unarmed")));
  actor.items.set("javelin",{id:"javelin",name:"Javelin",type:"weapon",system:{type:{value:"simpleM"},properties:new Set(["thr"])}});
  assert.ok(find("javelin",attack("ranged"),"thrown"));
  assert.equal(find("bow",attack("ranged")),undefined);
  assert.equal(find("touch",attack("melee","spell")),undefined);
  assert.equal(find("shining",melee),undefined);
  const entry=find("sword",melee);
  for(const flavor of ["Shining Smite","閃耀斬","闪耀斩","閃耀斬 Shining Smite"]){
    assert.ok(markExistingDamage([entry],{rolls:[{options:{flavor}}]})[0].disabledReason,flavor);
  }
  assert.ok(!markExistingDamage([entry],{rolls:[{parts:["2d6"],options:{type:"radiant"}}]})[0].disabledReason);
  actor.items.delete(shining.id);
  assert.equal(find("sword",melee),undefined);
});

test("Shining Smite scales from second level, includes eligible pact slots and never adds the fiend/undead bonus",()=>{
  const {actor,config,find}=shiningFixture();
  const entry=find("sword",attack("melee"));
  assert.deepEqual(entry.slots.map(slot=>slot.key),["spell2","spell3","spell9","pact"]);
  for(const [key,formula] of [["spell2","2d6"],["spell3","3d6"],["spell9","9d6"],["pact","3d6"]]){
    entry.slotKey=key;
    entry.specialTarget=true;
    replaceExtras(config,[entry],new Set([0]));
    assert.deepEqual(config.rolls[1].parts,[formula]);
    assert.equal(config.rolls[1].options.type,"radiant");
    assert.equal(config.rolls[1].options.optionalDamageSlot.kind,"shining");
  }
  actor.system.spells.pact.level=1;
  assert.ok(!spellSlots(actor,"shining").some(slot=>slot.key==="pact"));
});

test("custom riders and Shining Smite compete for slots, preserve the custom formula and charge only a confirmed roll",async()=>{
  const {actor,config,find}=shiningFixture();
  const rider={id:"sigil",name:"家族徽记",type:"feat"};
  actor.items.set(rider.id,rider);
  const [definition]=parseOptions("Sigil | 1d8 + 2 | radiant | 家族徽记 | slot",{radiant:{}},()=>true);
  const [custom]=availableOptions([definition],actor,"sword",attack("melee"));
  assert.ok(custom.consumeSlot);
  assert.ok(custom.slots.some(slot=>slot.key==="spell1"));
  const shining=find("sword",attack("melee"));
  custom.slotKey=shining.slotKey="pact";
  config.isCritical=true;
  const choices=[custom,shining], both=new Set([0,1]);
  replaceExtras(config,choices,both);
  assert.deepEqual(config.rolls.slice(1).map(r=>r.parts),[["1d8 + 2"],["3d6"]]);
  assert.deepEqual(config.rolls.slice(1).map(r=>r.options.optionalDamageSlot.kind),["custom","shining"]);
  assert.equal(config.rolls[1].options.optionalDamageSlot.abilityId,rider.id);
  const evaluate=consumptionWrapper(async()=>{});
  await evaluate(config.rolls,{...config,evaluate:false});
  await assert.rejects(consumptionWrapper(async()=>{throw Error("dice");})(config.rolls,config),/dice/);
  replaceExtras(config,choices,new Set());
  await evaluate(config.rolls,config);
  assert.equal(actor.system.spells.pact.value,2);
  replaceExtras(config,choices,both);
  actor.system.spells.pact.value=1;
  let diceCalls=0;
  await assert.rejects(consumptionWrapper(async()=>{diceCalls++;})(config.rolls,config));
  assert.equal(diceCalls,0);
  assert.equal(actor.system.spells.pact.value,1);
  actor.system.spells.pact.value=2;
  await evaluate(config.rolls,config);
  await evaluate(config.rolls,config);
  assert.equal(actor.system.spells.pact.value,0);
  assert.equal(actor.system.spells.spell2.value,1);
});

test("custom slot scaling uses the selected ordinary or pact level, defers critical damage to dnd5e and spends just one slot", async()=>{
  const {actor,config}=setup();
  actor.items.set("ward",{id:"ward",name:"Ward",type:"feat"});
  actor.system.spells.spell2={max:2,value:2};
  actor.system.spells.pact.level=5;
  const [definition]=parseOptions("Ward | 3d8 | radiant | Ward | slot | 2 | 1d8",{radiant:{}},()=>true);
  const [entry]=availableOptions([definition],actor);
  assert.deepEqual(entry.slots.map(slot=>slot.key),["spell2","spell3","spell9","pact"]);
  assert.equal(entry.slotKey,"spell2");
  config.isCritical=true;
  for(const [key,expected] of [["spell2","3d8"],["spell3","4d8"],["pact","6d8"]]){
    entry.slotKey=key;
    replaceExtras(config,[entry],new Set([0]));
    const roll=config.rolls[1];
    assert.deepEqual(roll.parts,[expected]);
    assert.equal(roll.options.type,"radiant");
    assert.equal(roll.options.isCritical,true);
    assert.equal(roll.options.critical.multiplier,undefined);
    assert.equal(roll.options.optionalDamageSlot.slotMinLevel,2);
  }
  const evaluate=consumptionWrapper(async()=>{});
  await evaluate(config.rolls,{...config,evaluate:false});
  assert.equal(actor.system.spells.pact.value,2);
  await evaluate(config.rolls,config);
  await evaluate(config.rolls,config);
  assert.equal(actor.system.spells.pact.value,1);
  assert.equal(actor.system.spells.spell2.value,2);
});

test("lower-than-minimum and changed pact pools cannot be charged even when a retained roll contains a slot request",async()=>{
  const {actor,config}=setup();
  const request={kind:"custom",abilityId:"f",slotMinLevel:2};
  let evaluated=0;
  const evaluate=consumptionWrapper(async()=>{evaluated++;});
  const makeRoll=(key,level,slotMinLevel=2)=>({options:{[ID]:true,optionalDamageSlot:{...request,key,level,slotMinLevel}}});
  await assert.rejects(evaluate([makeRoll("spell1",1)],config));
  actor.system.spells.pact.level=1;
  await assert.rejects(evaluate([makeRoll("pact",3)],config));
  await assert.rejects(evaluate([makeRoll("pact",1)],config));
  for(const floor of [0,2.5,10]) await assert.rejects(evaluate([makeRoll("spell3",3,floor)],config));
  assert.equal(evaluated,0);
  assert.deepEqual([actor.system.spells.spell1.value,actor.system.spells.spell3.value,actor.system.spells.pact.value],[2,1,2]);
});

test("minimum-only and legacy custom riders do not scale, and complex base damage preserves each data reference",()=>{
  const {actor,config}=setup();
  actor.items.set("ink",{id:"ink",name:"Sigil",type:"feat"});
  actor.system.spells.pact.level=5;
  for(const [suffix,expectedFloor] of [["slot",1],["slot | 2",2]]){
    const [definition]=parseOptions("Sigil | 2d6 + @mod | force | Sigil | "+suffix,{force:{}},()=>true);
    const [entry]=availableOptions([definition],actor);
    assert.equal(entry.slotMinLevel,expectedFloor);
    entry.slotKey="pact";
    replaceExtras(config,[entry],new Set([0]));
    assert.deepEqual(config.rolls[1].parts,["2d6 + @mod"]);
  }
  const [definition]=parseOptions("Sigil | 2d6 + @mod | force | Sigil | slot | 3 | 1d4 + 2",{force:{}},()=>true);
  const [entry]=availableOptions([definition],actor);
  entry.slotKey="pact";
  replaceExtras(config,[entry],new Set([0]));
  const formula=config.rolls[1].parts[0];
  assert.equal((formula.match(/@mod/g)??[]).length,1);
  assert.match(formula,/2d6/);
  const upcastDice=[...formula.matchAll(/(\d+)d4/g)];
  assert.equal(upcastDice.reduce((sum,match)=>sum+Number(match[1]),0),2);
  const constants=formula.replace(/\d+d\d+|@mod/g,"0").match(/\d+/g);
  assert.equal(constants.map(Number).reduce((sum,value)=>sum+value,0),4);
  assert.equal(entry.formula,"2d6 + @mod");
});

test("native smite damage and programmatic multiple selections cannot combine Divine and Shining Smite",async()=>{
  const {actor,config}=shiningFixture();
  const smites=availableOptions(entries,actor,"sword",attack("melee")).filter(e=>e.smite);
  for(const [first,other] of [["divine","shining"],["shining","divine"]]){
    const order=[first,other,"eldritch"].map(kind=>smites.find(e=>e.smite===kind));
    replaceExtras(config,order,new Set([0,1,2]));
    assert.deepEqual(config.rolls.slice(1).map(r=>r.options.optionalDamageSlot.kind),[first,"eldritch"]);
    const native=actor.items.get(first==="shining"?"shining":"d");
    const marked=markExistingDamage(order,{subject:{item:native},rolls:[{parts:["1d8"],options:{type:"radiant"}}]});
    assert.ok(!marked.some(e=>e.smite===other && !e.disabledReason),native.name);
    const activity={...attack("melee"),item:actor.items.get("sword"),name:native.name};
    assert.ok(markExistingDamage(order,{subject:activity,rolls:[]}).find(e=>e.smite===other).disabledReason);
    const flavored=markExistingDamage(order,{rolls:[{parts:["2d8"],options:{flavor:native.name}}]});
    assert.ok(flavored.find(e=>e.smite===other).disabledReason);
    assert.ok(!flavored.find(e=>e.smite==="eldritch").disabledReason);
  }
  const conflict=["divine","shining"].map(kind=>{
    const one={rolls:[config.rolls[0]]};
    replaceExtras(one,[smites.find(e=>e.smite===kind)],new Set([0]));
    return one.rolls[1];
  });
  let evaluated=0;
  await assert.rejects(consumptionWrapper(async()=>{evaluated++;})(conflict,config));
  assert.equal(evaluated,0);
  assert.deepEqual([actor.system.spells.spell1.value,actor.system.spells.spell2.value],[2,1]);
});
test('only owned abilities show; direct smite source is excluded; slots restricted by kind',()=>{
  const {actor}=setup();
  assert.deepEqual(spellSlots(actor,'eldritch').map(s=>s.key),['pact']);
  assert.deepEqual(spellSlots(actor,'divine').map(s=>s.key),['spell1','spell3','spell9','pact']);
  assert.ok(!availableOptions(entries,actor,'d').some(e=>e.smite==='divine'));
  actor.items.delete('e');
  assert.ok(!availableOptions(entries,actor).some(e=>e.smite==='eldritch'));
});
test('2024 divine scales from 2d8 to 10d8 and target adds exactly one d8',()=>{
  const {actor}=setup(); const e=availableOptions(entries,actor).find(e=>e.smite==='divine');
  assert.equal(smiteFormula(e),'2d8');
  e.slotKey='spell3'; assert.equal(smiteFormula(e),'4d8');
  e.specialTarget=true; assert.equal(smiteFormula(e),'5d8');
  e.slotKey='spell9'; assert.equal(smiteFormula(e),'11d8');
  e.slotKey='pact'; assert.equal(smiteFormula(e),'5d8');
});
test('eldritch uses pact level plus one and ignores special-target flag',()=>{
  const {actor}=setup(); const e=availableOptions(entries,actor).find(e=>e.smite==='eldritch');
  e.specialTarget=true; assert.equal(smiteFormula(e),'4d8');
  actor.system.spells.pact.value=0;
  assert.ok(availableOptions(entries,actor).find(e=>e.smite==='eldritch').disabledReason);
});
test('selected pools debit independently, once even on critical/re-evaluation',async()=>{
  const {actor,config}=setup(); config.isCritical=true;
  const rolls=selected(actor,config,['divine','eldritch']);
  assert.equal(rolls[1].options.isCritical,true);
  const evaluate=consumptionWrapper(async()=>{});
  await evaluate(rolls,config); await evaluate(rolls,config);
  assert.equal(actor.system.spells.spell1.value,1);
  assert.equal(actor.system.spells.pact.value,1);
});
test('two smites on one pact pool need two slots and insufficient funds stop before dice',async()=>{
  const {actor,config}=setup();
  const list=availableOptions(entries,actor).filter(e=>e.smite);
  list.forEach(e=>e.slotKey='pact');
  replaceExtras(config,list,new Set([0,1]));
  actor.system.spells.pact.value=1;
  let calls=0; const evaluate=consumptionWrapper(async()=>{calls++;});
  await assert.rejects(evaluate(config.rolls,config)); assert.equal(calls,0);
  assert.equal(actor.system.spells.pact.value,1);
  actor.system.spells.pact.value=2;
  await evaluate(config.rolls,config); assert.equal(actor.system.spells.pact.value,0);
});
test('cancel, preview, failed evaluation, missing ability and changed pact level never debit',async()=>{
  const {actor,config}=setup(); const rolls=selected(actor,config,['eldritch']);
  const evaluate=consumptionWrapper(async()=>{});
  await evaluate([],config); await evaluate(rolls,{...config,evaluate:false});
  await assert.rejects(consumptionWrapper(async()=>{throw Error('dice');})(rolls,config));
  actor.system.spells.pact.level=4;
  await assert.rejects(evaluate(rolls,config));
  actor.system.spells.pact.level=3; actor.items.delete('e');
  await assert.rejects(evaluate(rolls,config)); assert.equal(actor.system.spells.pact.value,2);
});
test('last slot cannot be spent twice in concurrent same-browser dialogs',async()=>{
  const {actor,config}=setup(); actor.system.spells.spell1.value=1;
  const rolls=selected(actor,config,['divine']);
  const second=structuredClone(rolls);
  const evaluate=consumptionWrapper(async()=>{});
  const result=await Promise.allSettled([evaluate(rolls,config),evaluate(second,config)]);
  assert.deepEqual(result.map(r=>r.status),['fulfilled','rejected']);
  assert.equal(actor.system.spells.spell1.value,0);
});
test('slot write failure prevents item debit; item write failure refunds slot debit',async()=>{
  const {actor,config}=setup();
  const list=availableOptions(entries,actor).filter(e=>e.smite==='divine'||e.consumes);
  replaceExtras(config,list,new Set([0,1]));
  const update=actor.update;
  actor.update=async()=>{throw Error('slot save');};
  await assert.rejects(consumptionWrapper(async()=>{})(config.rolls,config));
  assert.equal(actor.items.get('f').system.uses.spent,0);
  actor.update=update; actor.updateEmbeddedDocuments=async()=>{throw Error('item save');};
  await assert.rejects(consumptionWrapper(async()=>{})(config.rolls,config));
  assert.equal(actor.system.spells.spell1.value,2);
});
test('migration adds only smites, preserves deleted presets/custom formulas and empty list',()=>{
  const old='Custom | 1d6 | force';
  const next=migrateOptions(old,PRESETS.slice(5,7));
  assert.equal(next.split('\n').length,3);
  assert.equal(migrateOptions(next,PRESETS.slice(5,7)),next);
  assert.equal(migrateOptions('',PRESETS.slice(5,7)),'');
  const custom='Divine Smite | 3d8 | radiant';
  assert.ok(migrateOptions(custom,PRESETS.slice(5,7)).startsWith(custom));
});
test('Document.update may replace dotted keys with nested data without breaking verification or refunds',async()=>{
  const {actor,config}=setup();
  const update=actor.update;
  actor.update=async function(data) {
    await update.call(this,data);
    const nested={};
    for(const [path,value] of Object.entries(data)) {
      nested[path.split('.')[2]]={value}; delete data[path];
    }
    data.system={spells:nested};
    return this;
  };
  const rolls=selected(actor,config,['divine','eldritch']);
  await consumptionWrapper(async()=>{})(rolls,config);
  assert.equal(actor.system.spells.spell1.value,1);
  assert.equal(actor.system.spells.pact.value,1);
  const list=availableOptions(entries,actor).filter(e=>e.smite==='divine'||e.consumes);
  replaceExtras(config,list,new Set([0,1]));
  actor.updateEmbeddedDocuments=async()=>{throw Error('item save');};
  await assert.rejects(consumptionWrapper(async()=>{})(config.rolls,config),/item save/);
  assert.equal(actor.system.spells.spell1.value,1);
});
