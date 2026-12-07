import {damageTypeLabel, t} from "./i18n.mjs";
import {parseAbilityAliases} from "./options.mjs";

// Keep the generated row compatible with the advanced text editor.
export function customRow(data, types) {
 const label=String(data.label??"").trim(), aliases=String(data.aliases??"").trim()||label;
 if(!label || /[|\r\n]/.test(label+aliases)) throw new Error(t("wizard.invalidName"));
 parseAbilityAliases(aliases);
 const count=Number(data.count),faces=Number(data.faces),bonus=Number(data.bonus??0);
 if(!Number.isInteger(count)||count<1||count>100)throw new Error(t("wizard.invalidCount"));
 if(![4,6,8,10,12,20,100].includes(faces))throw new Error(t("wizard.invalidFaces"));
 if(!Number.isInteger(bonus)||Math.abs(bonus)>10000)throw new Error(t("wizard.invalidBonus"));
 if(data.type!=="inherit"&&!Object.hasOwn(types,data.type))throw new Error(t("wizard.invalidType"));
 const formula=count+"d"+faces+(bonus>0?" + "+bonus:bonus<0?" - "+Math.abs(bonus):"");
 const fields=[label,formula,data.type,aliases];
 if(data.consumeSlot===true)fields.push("slot");
 return fields.join(" | ");
}
export const escapeWizard = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export async function quickAdd(types) {
 const data={label:"",count:1,faces:6,bonus:0,type:"inherit",aliases:"",consumeSlot:false};
 const steps=[
  {key:"label",title:t("wizard.label"),hint:t("wizard.labelHint"),input:"text"},
  {key:"count",title:t("wizard.count"),hint:t("wizard.countHint"),input:"number",min:1,max:100},
  {key:"faces",title:t("wizard.faces"),choices:[4,6,8,10,12,20,100].map(n=>[n,"d"+n])},
  {key:"bonus",title:t("wizard.bonus"),hint:t("wizard.bonusHint"),input:"number",min:-10000,max:10000},
  {key:"type",title:t("wizard.type"),choices:[["inherit",t("wizard.inherit")],...Object.entries(types).map(([k,v])=>[k,damageTypeLabel(k,v)])]},
  {key:"aliases",title:t("wizard.aliases"),hint:t("wizard.aliasesHint"),input:"text"}
 ];
 let index=0;
 while(index<steps.length) {
  const step=steps[index],esc=escapeWizard;
  const field=step.choices?'<select name="value">'+step.choices.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(data[step.key])===String(v)?'selected':'')+'>'+esc(l)+'</option>').join("")+'</select>':
   '<input name="value" type="'+step.input+'" value="'+esc(data[step.key])+'" '+(step.input==="number"?'min="'+step.min+'" max="'+step.max+'" step="1"':'')+'>';
  const slotField=step.key==="aliases" ? '<label><input type="checkbox" name="consumeSlot" '+(data.consumeSlot?'checked':'')+'> '+esc(t("wizard.consumeSlot"))+'</label>' : '';
  const answer=await new Promise(resolve=>{
   const read=html=>{
    const form=html[0]??html;
    if(step.key==="aliases")data.consumeSlot=form.querySelector('[name="consumeSlot"]')?.checked===true;
    return form.querySelector('[name="value"]').value;
   };
   const buttons={};
   if(index)buttons.back={label:t("wizard.back"),callback:html=>resolve({back:true,value:read(html)})};
   buttons.next={label:index===steps.length-1?t("wizard.add"):t("wizard.next"),callback:html=>resolve({value:read(html)})};
   buttons.cancel={label:t("wizard.cancel"),callback:()=>resolve(null)};
   new Dialog({title:t("wizard.title", {step:index+1, total:steps.length}),
    content:'<div class="optional-damage-wizard"><p><i class="fas fa-dice"></i> '+esc(step.title)+'</p><label>'+esc(step.title)+field+'</label><p class="notes">'+esc(step.hint??"")+'</p>'+slotField+'<p>'+esc(t("wizard.current", {name:data.label||t("wizard.unnamed"), count:data.count, faces:data.faces}))+'</p></div>',
    buttons,default:"next",close:()=>resolve(null)
   },{width:460}).render(true);
  });
  if(!answer)return null;
  data[step.key]=answer.value;
  if(answer.back){index--;continue;}
  try {
   // Validate only this step; returning to an earlier step must not trap invalid later data.
   const candidate={label:"damage",count:1,faces:6,bonus:0,type:"inherit",aliases:""};
   candidate[step.key]=data[step.key];
   customRow(candidate,types);
   if(index===steps.length-1)customRow(data,types);
   index++;
  }catch(error){ui.notifications.error(error.message);}
 }
 return customRow(data,types);
}
