import {t} from "./i18n.mjs";
import {objectMatchesAbility} from "./rules.mjs";
// DnD5e 5.3.3: class hd.spent, item uses.spent and embedded activity uses.spent.
export const resourceItems = actor => Array.from(actor?.items?.values?.() ?? actor?.items ?? []);
export const resourceActivities = item => Array.from(item?.system?.activities?.values?.() ?? Object.values(item?.system?.activities ?? {}));
export function resourceRead(object,path) {
 return path.split(".").reduce((v,k)=>v?.[k] ?? v?.get?.(k),object);
}
export const resourceMatches = objectMatchesAbility;
export function resourceStatus(actor,r) {
 const item=r.itemId?resourceItems(actor).find(i=>i.id===r.itemId):undefined;
 const doc=r.itemId?item:actor;
 if(!doc || !doc.isOwner)return {reason:t("resource.missingOrUnowned"),remaining:0,maximum:0};
 const current=resourceRead(doc,r.path);
 let maximum,remaining;
 if(r.direction===-1) {
  maximum=resourceRead(doc,r.path.replace(/\.value$/,".max"));
  remaining=current;
 } else {
  const base=r.path.replace(/\.spent$/,"");
  maximum=resourceRead(doc,base+".max");
  remaining=maximum-current;
 }
 if(!Number.isInteger(current)||current<0||!Number.isFinite(maximum)||maximum<0)
  return {reason:t("resource.unreadable"),remaining:0,maximum:0};
 return {remaining:Math.max(0,remaining),maximum,reason:remaining<r.cost?t("resource.insufficient"):""};
}
function usesResource(item,activity,cost=1) {
 return {itemId:item.id,path:activity?"system.activities."+(activity.id??activity._id)+".uses.spent":"system.uses.spent",
  cost,label:activity?item.name+" → "+activity.name:item.name};
}
const POOLS={
 psionic:["Psionic Energy Dice","Psionic Energy Die","Psionic Power","Psionic Energy","靈能骰","靈能能量骰","靈能力量","靈能之力","灵能骰","灵能能量骰","灵能力量","灵能之力"],
 harm:["Monk's Focus","monks-focus","Ki","Ki Points","Focus Point","Focus Points","氣","氣點","集中力","武僧專注","武僧集中力","武僧之氣","气","气点","专注点","武僧专注","武僧之气"]
};
// Dedicated resource entries outrank legacy parent counters and activity consumption links.
const PRIMARY_POOLS={
 psionic:["Psionic Energy Die","Psionic Energy Dice"],
 harm:["Focus Point","Focus Points"]
};
function attributeRequest(actor, id, cost, label) {
 const base = "system.resources." + id;
 const tracksSpent = resourceRead(actor._source, base + ".spent") !== undefined
  && resourceRead(actor._source, base + ".value") === undefined;
 return {path:base + (tracksSpent ? ".spent" : ".value"), direction:tracksSpent ? 1 : -1, cost, label};
}
function primaryResource(actor,key) {
 const names=PRIMARY_POOLS[key];
 if(!names)return null;
 const poolName=t(key==="psionic"?"resource.psionicDie":"resource.focusPoint");
 const items=resourceItems(actor).filter(i=>resourceMatches(i,names));
 if(items.length>1)return {error:t("resource.duplicatePrimaryPool",{name:poolName})};
 if(items.length===1)return {requests:[usesResource(items[0])]};
 const activities=resourceItems(actor).flatMap(item=>resourceActivities(item)
  .filter(activity=>resourceMatches(activity,names)).map(activity=>({item,activity})));
 if(activities.length>1)return {error:t("resource.duplicatePrimaryActivity",{name:poolName})};
 if(activities.length===1)return {requests:[usesResource(activities[0].item,activities[0].activity)]};
 const attributes=Object.entries(actor.system?.resources??{}).filter(([,r])=>resourceMatches({name:r.label},names));
 if(attributes.length>1)return {error:t("resource.duplicatePrimaryAttribute",{name:poolName})};
 if(attributes.length===1) {
  const [id,data]=attributes[0];
  return {requests:[attributeRequest(actor,id,1,data.label)]};
 }
 return null;
}
export function bindResource(actor,owned,key,activityNames) {
 const primary=primaryResource(actor,key);
 if(primary)return primary;
 const exact=owned.flatMap(item=>resourceActivities(item).filter(a=>resourceMatches(a,activityNames)).map(activity=>({item,activity})));
 if(exact.length>1)return {error:t("resource.duplicateActivity")};
 const selected=exact[0] ?? (owned.length===1?{item:owned[0]}:undefined);
 if(!selected)return {error:t("resource.ambiguousFeature")};
 const {item,activity}=selected;
 const targets=activity?.consumption?.targets??[];
 if(targets.length) {
  const requests=[];
  for(const target of targets) {
   const cost=Number(target.value??1);
   if(!Number.isInteger(cost)||cost<1||target.scaling?.mode)return {error:t("resource.unsupportedCost")};
   if(target.type==="itemUses") {
    const pool=target.target?resourceItems(actor).find(i=>i.id===target.target):item;
    if(!pool)return {error:t("resource.missingLinkedResource")};
    requests.push(usesResource(pool,null,cost));
   } else if(target.type==="activityUses") requests.push(usesResource(item,activity,cost));
   else if(target.type==="attribute"&&/^resources\.[\w-]+\.value$/.test(target.target)) {
    const id=target.target.split(".")[1];
    requests.push(attributeRequest(actor,id,cost,actor.system.resources?.[id]?.label || id));
   } else return {error:t("resource.unsupportedTarget")};
  }
  return {requests};
 }
 if(activity?.uses?.max>0)return {requests:[usesResource(item,activity)]};
 // Prefer the shared pool over feature-local counters when no explicit target exists.
 const pools=resourceItems(actor).filter(i=>i.type==="feat"&&resourceMatches(i,POOLS[key]??[]));
 if(pools.length>1)return {error:t("resource.duplicatePools")};
 if(pools.length===1)return {requests:[usesResource(pools[0])]};
 if(item.system?.uses?.max>0)return {requests:[usesResource(item)]};
 const attributes=Object.entries(actor.system?.resources??{}).filter(([,r])=>resourceMatches({name:r.label},POOLS[key]??[]));
 if(attributes.length===1)return {requests:[attributeRequest(actor,attributes[0][0],1,attributes[0][1].label)]};
 return {error:attributes.length>1?t("resource.duplicateActorResources"):t("resource.missingPool")};
}
export function hitDicePools(actor) {
 return resourceItems(actor).filter(i=>i.type==="class").flatMap(item=>{
  const hd=item.system?.hd;
  if(!/^d(6|8|10|12)$/.test(hd?.denomination??""))return [];
  const max=hd.max??(Number(item.system.levels)+(Number(hd.additional)||0)),spent=hd.spent;
  return [{item,denomination:hd.denomination,maximum:max,
   remaining:Number.isInteger(spent)&&spent>=0&&Number.isFinite(max)?Math.max(0,max-spent):0,
   valid:Number.isInteger(spent)&&spent>=0&&Number.isFinite(max)&&max>=0}];
 });
}
export function hitDiceRequests(formula) {
 const terms=String(formula).replace(/\s/g,"").split("+"),requests=[];
 for(const term of terms) {
  const match=term.match(/^([12])d(6|8|10|12)$/);
  if(!match)throw Error(t("resource.unsupportedHitDice"));
  requests.push({kind:"hitDice",denomination:"d"+match[2],cost:Number(match[1])});
 }
 if(requests.reduce((n,r)=>n+r.cost,0)>2)throw Error(t("resource.hitDiceLimit"));
 return requests;
}
// Combine all selections before checking funds, so two abilities cannot spend the same last die.
export function resourcePlan(actor,requests) {
 const expanded=[],reserved=new Map();
 for(const r of requests) {
  if(!Number.isInteger(r.cost)||r.cost<1)throw Error(t("resource.invalidCost"));
  if(r.kind!=="hitDice"){expanded.push(r);continue;}
  const pools=hitDicePools(actor).filter(p=>p.denomination===r.denomination&&p.valid&&p.item.isOwner);
  let needed=r.cost;
  for(const p of pools) {
   const available=p.remaining-(reserved.get(p.item.id)??0),cost=Math.min(needed,Math.max(0,available));
   if(cost) {
    expanded.push({itemId:p.item.id,path:"system.hd.spent",cost,label:t("resource.hitDieLabel",{die:r.denomination})});
    reserved.set(p.item.id,(reserved.get(p.item.id)??0)+cost);needed-=cost;
   }
   if(!needed)break;
  }
  if(needed)throw Error(t("resource.unavailableHitDice",{die:r.denomination}));
 }
 const groups=new Map();
 for(const r of expanded) {
  const key=JSON.stringify([r.itemId??null,r.path]);
  if(groups.has(key))groups.get(key).cost+=r.cost;else groups.set(key,{...r});
 }
 const actorUpdates={},itemUpdates=new Map();
 for(const r of groups.values()) {
  const doc=r.itemId?resourceItems(actor).find(i=>i.id===r.itemId):actor;
  if(r.path==="system.hd.spent") {
   const pool=hitDicePools(actor).find(p=>p.item.id===r.itemId);
   if(!pool?.valid||!doc?.isOwner||pool.remaining<r.cost)throw Error(t("resource.insufficientHitDice"));
  } else {
   if(!/^(system\.uses\.spent|system\.activities\.[\w-]+\.uses\.spent|system\.resources\.[\w-]+\.(value|spent))$/.test(r.path))throw Error(t("resource.invalidField"));
   const status=resourceStatus(actor,r);
   if(status.reason)throw Error(t("resource.statusError",{label:r.label??t("resource.defaultLabel"),reason:status.reason}));
  }
  const value=resourceRead(doc,r.path)+(r.direction===-1?-r.cost:r.cost);
  if(r.itemId) {
   if(!itemUpdates.has(r.itemId))itemUpdates.set(r.itemId,{_id:r.itemId});
   itemUpdates.get(r.itemId)[r.path]=value;
  } else actorUpdates[r.path]=value;
 }
 return {actor:actorUpdates,items:[...itemUpdates.values()]};
}
export function resourceDescription(actor,requests) {
 return requests.map(r=>{
  if(r.kind==="hitDice") {
   const pools=hitDicePools(actor).filter(p=>p.denomination===r.denomination);
   return t("resource.hitDiceDescription",{die:r.denomination,remaining:pools.reduce((n,p)=>n+p.remaining,0),
    maximum:pools.reduce((n,p)=>n+(p.valid?p.maximum:0),0),cost:r.cost,
    source:pools.map(p=>p.item.name).join(t("resource.listSeparator"))||t("resource.missingClass")});
  }
  const s=resourceStatus(actor,r);const storage=r.path?.startsWith("system.activities.")?t("resource.activityUses"):r.path?.startsWith("system.resources.")?t("resource.actorResource"):t("resource.featureUses");
  return t("resource.costDescription",{source:r.label??t("resource.defaultLabel"),storage,remaining:s.remaining,maximum:s.maximum,cost:r.cost});
 }).join(t("resource.costSeparator"));
}
export function applyResourceBinding(entry,actor,binding) {
 entry.resourceRequests=binding.requests??[];
 entry.resourceText=binding.error??resourceDescription(actor,entry.resourceRequests);
 if(binding.error)entry.resourceError=binding.error;
 else try{resourcePlan(actor,entry.resourceRequests);}catch(error){entry.resourceError=error.message;}
 return entry;
}

/** Resolve the alternative Harm cost without ever borrowing the normal Ki pool. */
export function bindFlurryResource(actor,item,names) {
 const activities=resourceActivities(item);
 const own=activities.filter(a=>resourceMatches(a,names)&&a.uses?.max>0);
 if(own.length>1)return {error:t("resource.ambiguousFlurryUses")};
 if(own.length===1)return {requests:[usesResource(item,own[0])]};
 if(item.system?.uses?.max>0)return {requests:[usesResource(item)]};
 const named=activities.filter(a=>resourceMatches(a,names)&&a.consumption?.targets?.length);
 const linked=named.length?named:activities.filter(a=>a.consumption?.targets?.length);
 if(linked.length>1)return {error:t("resource.ambiguousFlurryConsumption")};
 if(!linked.length)return {requests:[usesResource(item)]};
 const activity=linked[0];
 if((activity.consumption.targets??[]).some(t=>!["itemUses","activityUses"].includes(t.type)))
  return {error:t("resource.flurrySourceType")};
 const binding=bindResource(actor,[item],"flurry",[activity.name]);
 if(binding.error)return binding;
 if(binding.requests.length!==1||binding.requests[0].cost!==1)
  return {error:t("resource.flurrySingleCost")};
 const request=binding.requests[0],pool=resourceItems(actor).find(i=>i.id===request.itemId);
 if(!pool||resourceMatches(pool,POOLS.harm))
  return {error:t("resource.flurryIndependent")};
 return binding;
}
