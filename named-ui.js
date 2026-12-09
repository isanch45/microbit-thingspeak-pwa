"use strict";
const P=SensorProtocol;
const CONFIG_KEY="microbit-named-sensors-v2";
let settings={mode:"auto",mapping:{},channel:"",verified:"",labels:{},readKey:""};
try{const old=JSON.parse(localStorage.getItem(CONFIG_KEY)||"{}");settings={...settings,...old,mapping:P.normalize(old.mapping),mode:["auto","csv","names"].includes(old.mode)?old.mode:"auto"};}catch{}
const seen=new Map(), latest=new Map(), cadence=new P.Cadence(), pending=new P.Pending();
let detectedMode="",inFlight=false,lastAttempt=0,localTimer=null,localSamples=new Map(),generation=0,initialized=false;
const modeSelect=$("dataFormat"),mappingBox=$("namedMapping"),mappingInfo=$("mappingNote");
const channelInput=$("channelId"),readInput=$("readKey");
function persist(){try{localStorage.setItem(CONFIG_KEY,JSON.stringify(settings));return true;}catch{return false;}}
function validId(x){return /^[1-9]\d{0,11}$/.test(String(x||""))?String(x):"";}
function channelStatus(msg){$("channelStatus").textContent=msg;}
function showMapping(){
 modeSelect.value=settings.mode;
 mappingBox.hidden=settings.mode==="csv"||(settings.mode==="auto"&&detectedMode==="csv");
 mappingBox.replaceChildren();
 const names=[...new Set([...Object.values(settings.mapping),...seen.keys()].filter(n=>Object.values(settings.mapping).includes(n)||(seen.get(n)||0)>=2||Object.values(settings.labels||{}).includes(n)))].sort();
 for(let i=1;i<=8;i++){
  const row=document.createElement("label"), label=document.createElement("span"),input=document.createElement("input");
  label.textContent="Field "+i+(settings.labels?.["field"+i]?" · "+settings.labels["field"+i]:"");
  input.setAttribute("list","sensorNames");input.maxLength=64;input.value=settings.mapping[i]||"";input.placeholder="Sense assignar";input.setAttribute("aria-label","Sensor Field "+i);
  input.addEventListener("change",()=>{const name=input.value.trim();const m={...settings.mapping};for(const k of Object.keys(m))if(m[k]===name)delete m[k];if(name)m[i]=name;else delete m[i];settings.mapping=P.normalize(m);pending.clear();mappingInfo.textContent=persist()?"Emparellament desat automàticament.":"No s'ha pogut desar.";showMapping();});
  row.append(label,input);mappingBox.append(row);
 }
 const dl=document.createElement("datalist");dl.id="sensorNames";for(const n of names){const o=document.createElement("option");o.value=n;dl.append(o);}mappingBox.append(dl);
}
function refreshLive(){
 const rows=$("liveSensors");rows.replaceChildren();
 for(const [name,v] of latest){const div=document.createElement("div");const a=document.createElement("span"),b=document.createElement("strong");a.textContent=name;b.textContent=v.value===null?"Lectura fallida":v.value;div.append(a,b);rows.append(div);}
 if(!latest.size)rows.textContent="Esperant lectures.";
 const gap=cadence.interval(),now=Date.now();
 $("formatStatus").textContent=detectedMode==="names"?"Per noms":detectedMode==="csv"?"CSV":"Encara no detectat";
 $("cadenceStatus").textContent=gap?formatDuration(gap):"Aprenent la freqüència…";
 $("lastReadingTime").textContent=cadence.latest?new Date(cadence.latest).toLocaleTimeString("ca-ES"):"—";
 $("nextReadingTime").textContent=gap&&cadence.latest?new Date(cadence.latest+gap).toLocaleTimeString("ca-ES"):"—";
 $("cadenceWarning").textContent=port&&keepReading&&gap&&now-cadence.latest>Math.max(gap*2.5,gap+30000)?"Fa més temps de l'habitual que no arriben lectures.":"";
}
function formatDuration(ms){return ms>=60000?Math.round(ms/6000)/10+" min":Math.round(ms/100)/10+" s";}
function resetData(){seen.clear();latest.clear();pending.clear();cadence.reset();detectedMode="";localSamples.clear();clearTimeout(localTimer);localTimer=null;showMapping();refreshLive();}
modeSelect.addEventListener("change",()=>{settings.mode=modeSelect.value;resetData();persist();});
$("clearSensors").addEventListener("click",()=>{seen.clear();showMapping();});
function flushLocal(){localTimer=null;if(!localSamples.size)return;const items=[...localSamples].slice(0,8);localSamples.clear();window.SensorDashboard?.ingestValues(items.map(x=>Number(x[1])),items.map(x=>x[0]));}
function ingestProtocol(line){
 const p=P.parse(line);if(!p||settings.mode!=="auto"&&settings.mode!==p.mode)return false;
 const now=Date.now();
 if(detectedMode!==p.mode){pending.clear();latest.clear();cadence.reset();clearTimeout(localTimer);localTimer=null;localSamples.clear();window.SensorDashboard?.beginSession();detectedMode=p.mode;showMapping();}
 if(p.mode==="csv"){
  cadence.add("CSV",now);latest.clear();p.values.forEach((v,i)=>{latest.set(settings.labels?.["field"+(i+1)]||"Field "+(i+1),{value:v,now});});
  window.SensorDashboard?.ingestValues(p.values.map(v=>v===null?null:Number(v)));
  pending.values.clear();if(getApiKey())p.values.forEach((v,i)=>pending.add("field"+(i+1),v,now));
 }else{
  const before=seen.get(p.name)||0;if(seen.has(p.name)||seen.size<128)seen.set(p.name,before+1);
  if(before===1||before===0&&(Object.values(settings.labels||{}).includes(p.name)||Object.values(settings.mapping).includes(p.name)))showMapping();
  if(latest.has(p.name)||latest.size<64)latest.set(p.name,{value:p.value,now});
  if(seen.has(p.name))cadence.add(p.name,now);
  if(p.value===null){localSamples.delete(p.name);for(const [field,name] of Object.entries(settings.mapping))if(name===p.name)pending.values.delete("field"+field);if(!pending.values.size)pending.first=null;}
  if(p.value!==null){localSamples.set(p.name,p.value);if(localTimer===null)localTimer=setTimeout(flushLocal,500);if(getApiKey())for(const [field,name] of Object.entries(settings.mapping))if(name===p.name)pending.add("field"+field,p.value,now);}
 }
 refreshLive();return true;
}
async function refreshLabels(){
 const id=validId(settings.channel),key=getApiKey(),gen=generation;if(!id){channelStatus("Encara no s'ha identificat el canal.");return;}
 const q=new URLSearchParams({results:"0"});if(settings.readKey)q.set("api_key",settings.readKey);
 try{const r=await fetch("https://api.thingspeak.com/channels/"+id+"/feeds.json?"+q,{cache:"no-store",signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();const data=await r.json();if(String(data.channel?.id)!==id)throw Error();if(gen!==generation||key!==getApiKey()||id!==settings.channel)return;settings.labels={};for(let i=1;i<=8;i++)if(data.channel["field"+i])settings.labels["field"+i]=String(data.channel["field"+i]);persist();showMapping();channelStatus("Canal "+id+" · noms dels camps actualitzats.");}
 catch{if(gen===generation)channelStatus("Canal "+id+" · camps no accessibles. Si és privat, indica la Read API Key; es mantenen els noms desats.");}
}
function adoptChannel(id){id=validId(id);if(!id)return false;if(settings.channel&&settings.channel!==id){settings.labels={};settings.mapping={};settings.readKey="";readInput.value="";pending.clear();}settings.channel=id;settings.verified=id;channelInput.value=id;persist();showMapping();return true;}
async function writeFields(fields,statusOnly=false){
 const key=getApiKey(),gen=generation;if(!key||inFlight)return;
 inFlight=true;lastAttempt=Date.now();const body=new URLSearchParams({api_key:key});if(statusOnly)body.set("status","Connector web MeteoEscoles inicialitzat");else for(const [k,v] of fields)body.set(k,v);
 if(!statusOnly)showLastSubmission(fields,lastAttempt,"pending");
 try{const r=await fetch("https://api.thingspeak.com/update.json",{method:"POST",body,cache:"no-store",signal:AbortSignal.timeout(10000)});const result=await r.json();if(!r.ok||!result||!Number.isInteger(Number(result.entry_id))||Number(result.entry_id)<=0)throw Error("Enviament no acceptat");if(gen!==generation||getApiKey()!==key)return;
 if(!statusOnly){showLastSubmission(fields,lastAttempt,"confirmed");log("ThingSpeak ha confirmat l'entrada "+result.entry_id+".");}
 if(validId(result.channel_id)&&(!settings.verified||settings.verified!==String(result.channel_id)||statusOnly)){adoptChannel(result.channel_id);await refreshLabels();}
 }catch{if(gen!==generation)return;if(statusOnly)channelStatus("No s'ha pogut confirmar el canal. Pots indicar-ne l'ID manualment.");else{showLastSubmission(fields,lastAttempt,"error");log("No s'ha pogut confirmar l'enviament; no es repeteix per evitar duplicats.");}}
 finally{inFlight=false;}
}
async function tick(){refreshLive();if(!getApiKey()||inFlight)return;if(!settings.verified&&!initialized){if(Date.now()-lastAttempt<15000)return;initialized=true;await writeFields([],true);return;}if(settings.channel&&!settings.verified)return;const f=pending.take(Date.now(),lastAttempt);if(f.length)await writeFields(f);}
function cloudChanged(oldKey,newKey){if(oldKey!==newKey){generation++;settings.channel="";settings.verified="";settings.labels={};if(oldKey)settings.mapping={};settings.readKey="";channelInput.value="";readInput.value="";pending.clear();initialized=false;persist();showMapping();}if(newKey){initialized=Boolean(settings.verified);channelStatus("Identificant el canal…");if(settings.channel)refreshLabels();}else channelStatus("Mode local.");}
$("refreshFields").addEventListener("click",()=>{const id=validId(channelInput.value.trim());if(!id){if(!channelInput.value.trim()&&getApiKey()){initialized=false;channelStatus("Tornant a identificar el canal…");return;}channelStatus("Introdueix un ID de canal vàlid.");return;}if(settings.verified&&settings.verified!==id&&getApiKey()){channelStatus("L'ID no coincideix amb el canal desat. Canvia la Write API Key si cal.");return;}generation++;settings.channel=id;settings.readKey=readInput.value.trim();if(!settings.verified)initialized=false;persist();refreshLabels();});
channelInput.value=settings.channel||"";readInput.value=settings.readKey||"";showMapping();refreshLive();if(settings.channel&&getApiKey())refreshLabels();setInterval(tick,1000);
