import {t} from "./i18n.mjs";
import {objectMatchesAbility} from "./rules.mjs";
import {resourceItems, resourceActivities, resourceMatches, bindResource, bindFlurryResource, hitDicePools, hitDiceRequests, applyResourceBinding} from "./resources.mjs";
// Opt-in damage presets. Conditions and manual costs are displayed to the player.
export const EXTRA_PRESETS = [
  [
    "暴徒：刺殺",
    "preset:thug",
    "inherit",
    "刺殺;Assassination;Thug;暴徒;暴徒 Thug;刺殺 Assassination"
  ],
  [
    "刺客：暗殺",
    "preset:assassinate",
    "inherit",
    "暗殺;Assassinate"
  ],
  [
    "凶蠻打擊",
    "preset:brutal",
    "inherit",
    "凶蠻打擊;Brutal Strike"
  ],
  [
    "狂亂",
    "preset:frenzy",
    "inherit",
    "狂亂;Frenzy"
  ],
  [
    "神性狂怒",
    "preset:fury",
    "radiant",
    "神性狂怒;Divine Fury"
  ],
  [
    "靈能打擊",
    "preset:psionic",
    "force",
    "靈能打擊;Psionic Strike"
  ],
  [
    "奪命之手",
    "preset:harm",
    "necrotic",
    "奪命之手;Hand of Harm"
  ],
  [
    "神聖打擊",
    "preset:divineStrike",
    "radiant",
    "神聖打擊;Divine Strike;Blessed Strikes;祝福打擊"
  ],
  [
    "強力施法（牧師）",
    "preset:clericPotent",
    "inherit",
    "強力施法;Potent Spellcasting;Blessed Strikes;祝福打擊"
  ],
  [
    "死亡牽引",
    "preset:pull",
    "necrotic",
    "死亡牽引;Pull of Death;Circle of Mortality;生死輪迴"
  ],
  [
    "原初打擊",
    "preset:primal",
    "cold",
    "原初打擊;Primal Strike;Elemental Fury;元素狂怒"
  ],
  [
    "強力施法（德魯伊）",
    "preset:druidPotent",
    "inherit",
    "強力施法;Potent Spellcasting;Elemental Fury;元素狂怒"
  ],
  [
    "月之形態",
    "preset:lunar",
    "radiant",
    "月之形態;Lunar Form"
  ],
  [
    "奧法衝擊",
    "preset:jolt",
    "force",
    "奧法衝擊;Arcane Jolt"
  ],
  [
    "閃電發射器",
    "preset:launcher",
    "lightning",
    "閃電發射器;Lightning Launcher"
  ],
  [
    "煉金學者",
    "preset:savant",
    "inherit",
    "煉金學者;Alchemical Savant"
  ],
  [
    "化學精通",
    "preset:chemical",
    "force",
    "化學精通;Chemical Mastery"
  ],
  [
    "導引精準",
    "preset:guided",
    "inherit",
    "導引精準;Guided Precision"
  ],
  [
    "吸命斬",
    "preset:lifedrinker",
    "necrotic",
    "吸命斬;Lifedrinker;Eldritch Invocations: Lifedrinker"
  ],
  [
    "光耀之魂",
    "preset:soul",
    "inherit",
    "光耀之魂;Radiant Soul"
  ],
  [
    "墓穴之觸",
    "preset:grave",
    "necrotic",
    "墓穴之觸;Grave Touched"
  ],
  [
    "元素親和",
    "preset:affinity",
    "inherit",
    "元素親和;Elemental Affinity"
  ],
  [
    "強效塑能",
    "preset:evocation",
    "inherit",
    "強效塑能;Empowered Evocation"
  ],
  [
    "天界顯化",
    "preset:celestial",
    "radiant",
    "天界顯化;Celestial Revelation"
  ],
  [
    "凶蠻攻擊",
    "preset:savage",
    "inherit",
    "凶蠻攻擊;野蠻攻擊;Savage Attacks"
  ],
  [
    "衝鋒者",
    "preset:charger",
    "inherit",
    "衝鋒者;Charger"
  ],
  [
    "巨武器大師",
    "preset:gwm",
    "inherit",
    "巨武器大師;Great Weapon Master"
  ],
  [
    "魔焰專家",
    "preset:spellfire",
    "inherit",
    "魔焰專家;Spellfire Adept"
  ],
  [
    "塑能增幅",
    "preset:fueled",
    "inherit",
    "塑能增幅;Fueled Evocation;Evocation Adept;塑能學派專家"
  ],
  [
    "冰霜之指",
    "preset:frost",
    "cold",
    "冰霜之指;Fingers of Frost"
  ]
];
export const EXTRA_KEYS = new Set([...EXTRA_PRESETS.map(p=>p[1]),"preset:radiant","preset:inspiration","preset:channeling"]);
const CLASSES = {
 ranger:["ranger","遊俠","游侠"], rogue:["rogue","遊蕩者","游荡者","盜賊","盗贼"], barbarian:["barbarian","野蠻人","野蛮人"], fighter:["fighter","戰士","战士"],
 paladin:["paladin","聖騎士","圣骑士"], monk:["monk","武僧"], cleric:["cleric","牧師","牧师"],
 druid:["druid","德魯伊","德鲁伊"], artificer:["artificer","奇械師","奇械师"], warlock:["warlock","契術師","契术师"],
 sorcerer:["sorcerer","術士","术士"], wizard:["wizard","法師","法师"], bard:["bard","吟遊詩人","吟游诗人"]
};
export function classLevel(actor,key) {
 const cls=resourceItems(actor).find(i=>i.type==="class" &&
  objectMatchesAbility(i,CLASSES[key]??[]));
 const n=Number(cls?.system?.levels);
 return Number.isInteger(n)&&n>0&&n<=20?n:0;
}
const RULES = {
 thug:["rogue",6],
 assassinate:["rogue",3],
 brutal:["barbarian",9],
 frenzy:["barbarian",3],
 fury:["barbarian",3],
 psionic:["fighter",3],
 radiant:["paladin",11],
 harm:["monk",3],
 divineStrike:["cleric",7],
 clericPotent:["cleric",7],
 pull:["cleric",3],
 primal:["druid",7],
 druidPotent:["druid",7],
 lunar:["druid",14],
 jolt:["artificer",9],
 launcher:["artificer",3],
 savant:["artificer",5],
 chemical:["artificer",15],
 guided:["artificer",5],
 lifedrinker:["warlock",9],
 soul:["warlock",6],
 grave:["warlock",6],
 affinity:["sorcerer",6],
 evocation:["wizard",10],
 inspiration:[null,0],
 channeling:["bard",6],
 celestial:[null,0],
 savage:[null,0],
 charger:[null,0],
 gwm:[null,0],
 spellfire:[null,0],
 fueled:[null,0],
 frost:[null,0]
};
export function resolveExtra(entry,actor,owned,sourceItemId,useStatus) {
 const key=entry.formula.slice(7), rule=RULES[key];
 if(!rule) return [];
 const [cls,min]=rule, level=cls?classLevel(actor,cls):0;
 if(cls&&level<min) return [];
 const source=resourceItems(actor).find(i=>i.id===sourceItemId);
 const spellOnly=["druidPotent","savant","chemical","soul","affinity","evocation","channeling","spellfire","fueled"];
 if(spellOnly.includes(key)&&source?.type!=="spell") return [];
 if(key==="druidPotent"&&Number(source.system?.level)!==0) return [];
 if(key==="channeling"&&!(Number(source.system?.level)>0)) return [];
 const prof=Number(actor.system?.attributes?.prof);
 const mod=a=>Number(actor.system?.abilities?.[a]?.mod);
 const e={...entry,presetKey:key,note:t(`preset.note.${key}`),consumes:false,sourceItemId:owned[0].id};
 const choose=(formulas,types=[entry.type])=>{
  e.choices=formulas.flatMap(formula=>types.map(type=>({formula:String(formula),type})));
  e.formula=e.choices[0].formula;e.type=e.choices[0].type;e.choicePending=true;
 };
 const die=[4,6,8,10,12].map(d=>"1d"+d);
 const martial=level>=17?12:level>=11?10:level>=5?8:6;
 switch(key) {
 case "thug": {
  const low=Math.floor(prof/2),high=Math.ceil(prof/2);
  if(!Number.isFinite(prof)||low<1)return [];
  if(low===high)e.formula=low+"d6";else choose([low+"d6",high+"d6"]);
  break;
 }
 case "assassinate":e.formula=String(level);break;
 case "brutal":e.formula=level>=17?"2d10":"1d10";break;
 case "frenzy":e.formula=(level>=16?4:level>=9?3:2)+"d6";break;
 case "fury":choose(["1d6 + "+Math.floor(level/2)],["radiant","necrotic"]);break;
 case "psionic":e.formula="1d"+(level>=17?12:level>=11?10:level>=5?8:6)+" + "+mod("int");break;
 case "radiant":e.formula="1d8";break;
 case "harm":e.formula="1d"+martial+" + "+mod("wis");break;
 case "divineStrike":choose([level>=14?"2d8":"1d8"],["radiant","necrotic"]);e.choicePending=false;break;
 case "primal":choose([level>=15?"2d8":"1d8"],["cold","fire","lightning","thunder"]);break;
 case "clericPotent":case "druidPotent":e.formula=String(mod("wis"));break;
 case "pull":e.formula=level>=11?"1d6":"1d4";break;
 case "lunar":e.formula="2d10";break;
 case "jolt": {
  e.formula=level>=15?"4d6":"2d6";e.consumes=true;
  const status=useStatus(owned[0]);Object.assign(e,status,{disabledReason:status.reason});break;
 }
 case "launcher":e.formula="1d6";break;
 case "savant":choose([mod("int")],["acid","fire","poison"]);break;
 case "chemical":e.formula="2d8";break;
 case "guided":case "evocation":e.formula=String(mod("int"));break;
 case "lifedrinker":choose(["1d6"],["necrotic","psychic","radiant"]);break;
 case "soul":choose([mod("cha")],["fire","radiant"]);break;
 case "grave":choose(die,["necrotic"]);break;
 case "affinity":choose([mod("cha")],["acid","cold","fire","lightning","poison"]);break;
 case "inspiration":choose(["1d6","1d8","1d10","1d12"]);break;
 case "channeling":e.formula="1d6";break;
 case "celestial":choose([prof],["radiant","necrotic"]);break;
 case "savage":choose(die);e.noCritical=true;e.requiresCritical=true;break;
 case "charger":e.formula="1d8";break;
 case "gwm":e.formula=String(prof);break;
 case "spellfire":case "fueled":{
  const sizes=[...new Set(hitDicePools(actor).map(p=>Number(p.denomination.slice(1))))];
  const ds=sizes.length?sizes:[6,8,10,12], formulas=ds.map(d=>"1d"+d);
  for(let a=0;a<ds.length;a++)for(let b=a;b<ds.length;b++)
   formulas.push(ds[a]===ds[b]?"2d"+ds[a]:"1d"+ds[a]+" + 1d"+ds[b]);
  choose(formulas,key==="spellfire"?["radiant"]:["inherit"]);
  e.choices=e.choices.map(choice=>({...choice,resourceRequests:hitDiceRequests(choice.formula)}));
  e.resourceRequests=[];e.resourceText=t("options.chooseHitDice");
  break;
 }
 case "frost":e.formula=prof+"d4";break;
 }
 if(["psionic","harm"].includes(key)) {
  applyResourceBinding(e,actor,bindResource(actor,owned,key,key==="psionic"?["Psionic Strike","靈能打擊","灵能打击","靈能打擊 Psionic Strike","灵能打击 Psionic Strike"]:["Hand of Harm","奪命之手","夺命之手","奪命之手 Hand of Harm","夺命之手 Hand of Harm"]));
 }
 if(/NaN|undefined/.test(e.formula)||e.choices?.some(c=>/NaN|undefined/.test(c.formula)))
  e.disabledReason=t("options.missingModifier");
 if(owned.length>1)e.disabledReason=t("options.multipleMatches");
 if(key==="harm"&&level>=11) {
  const flurryNames=["Flurry of Healing and Harm","flurry-of-healing-and-harm","活殺自在","活杀自在","活殺自在 Flurry of Healing and Harm","活杀自在 Flurry of Healing and Harm"];
  // The level-11 feature is evidence of the Mercy option even without a separate subclass item.
  const flurries=resourceItems(actor).filter(i=>i.type==="feat"&&
    (resourceMatches(i,flurryNames)||resourceActivities(i).some(a=>resourceMatches(a,flurryNames))));
  if(flurries.length && !flurries.some(i=>i.id===sourceItemId)) {
   const item=flurries[0];
   const binding=flurries.length>1?{error:t("options.multipleFlurryResources")}:
    bindFlurryResource(actor,item,flurryNames);
   const variant={...e,labelFormat:"options.flurryVariant",presetKey:"harmFlurry",
    sourceItemId:item.id,consumes:false,resourceRequests:[],resourceError:"",resourceText:"",
    note:t("options.flurryNote")};
   applyResourceBinding(variant,actor,binding);
   return [e,variant];
  }
 }
 return [e];
}
