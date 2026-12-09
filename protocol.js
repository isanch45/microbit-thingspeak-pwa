(function(root){
"use strict";
const numeric=v=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)&&Number.isFinite(Number(v));
const good=v=>numeric(v)&&Number(v)!==-999;
function parse(line){
 if(typeof line!=="string"||line.length>512||line.includes("\uFFFD"))return null;
 const n=/^([^,:\r\n\x00-\x1f]{1,64}):([^:]+)$/.exec(line);
 if(n){const name=n[1].trim(),value=n[2].trim();return name&&numeric(value)?{mode:"names",name,value:good(value)?value:null}:null;}
 const a=line.split(",").map(x=>x.trim());
 if(a.length>1&&/^\p{L}[\p{L}\p{N}_ .-]{0,63}$/u.test(a[0])&&!numeric(a[0]))a.shift();
 if(a.length<1||a.length>8||!a.every(x=>x===""||numeric(x)))return null;
 const values=a.map(x=>good(x)?x:null);
 return values.some(x=>x!==null)?{mode:"csv",values}:null;
}
function normalize(m){const o={};for(let i=1;i<=8;i++){const n=m?.[i];if(typeof n==="string"&&n.trim()&&n.length<=64&&!Object.values(o).includes(n))o[i]=n;}return o;}
class Cadence{
 constructor(){this.reset();}
 reset(){this.last=new Map();this.gaps=new Map();this.latest=0;}
 add(name,now){const prev=this.last.get(name);if(prev!==undefined&&now>prev){const gap=now-prev;if(gap>=200&&gap<=86400000){const a=this.gaps.get(name)||[];a.push(gap);this.gaps.set(name,a.slice(-5));}}this.last.set(name,now);this.latest=now;}
 interval(){const med=[];for(const a of this.gaps.values()){if(a.length<2)continue;const s=[...a].sort((a,b)=>a-b);med.push(s[Math.floor(s.length/2)]);}return med.length?Math.min(...med):null;}
}
class Pending{
 constructor(){this.clear();}
 clear(){this.values=new Map();this.first=null;}
 add(field,value,now){if(value===null)return;if(this.first===null)this.first=now;this.values.set(field,{value,now});}
 take(now,last,interval=15000){for(const [f,v] of this.values)if(now-v.now>30000)this.values.delete(f);if(!this.values.size){this.first=null;return [];}if(now-last<interval||now-this.first<1000)return [];const out=[...this.values].sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v])=>[k,v.value]);this.clear();return out;}
}
const api={parse,normalize,Cadence,Pending};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.SensorProtocol=api;
})(typeof globalThis!=="undefined"?globalThis:this);