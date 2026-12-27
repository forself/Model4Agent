// MIT · Model4Agent. Generate all examples here, with no input images or network.
import {createModel} from './model.mjs';
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {features,forward,inputs,hidden,stride,count}=createModel();
const seed=18461179;
let state=seed;
function next(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
const choice=n=>Math.floor(next()*n), color=()=>[next(),next(),next(),1];
const dirs=[[1,0],[0,1],[1,1],[1,-1]];
const vector=n=>new Float64Array(n);
function sample() {
  const type=choice(7),a=color(),b=color(),background=color();
  const m=choice(5),s=m===0?0:m===1?1:m===2?-1:next()*2-1;
  const t=choice(3)===0?1:next()>.5?1:0;
  const ax=t?s:1,ay=t?1:s,shift=(next()-.5)*52;
  const gx=(next()-.5)/125,gy=(next()-.5)/125;
  const width=3+next()*19,r=5+next()*39,cx=(next()-.5)*78,cy=(next()-.5)*78;
  function image(x,y){
    const v=ax*x+ay*y+shift;
    let f;
    if(type===0)f=.5+v/95;
    else if(type===1)f=Number(v>0);
    else if(type===2)f=Number(Math.abs(v)<width);
    else if(type===3)f=Number((x-cx)**2+(y-cy)**2<r*r);
    else if(type===4)f=Number(Math.abs(x-cx)<r&&Math.abs(y-cy)<width);
    else if(type===5)f=Math.floor(v/width)&1;
    else f=Math.max(0,Math.min(1,.5+v/5));
    f=Math.min(1,Math.max(0,f));
    return a.map((c,k)=>k===3?1:Math.min(1,Math.max(0,
      .82*(c*(1-f)+f*b[k])+.18*background[k]+x*gx+y*gy)));
  }
  const truth=image(0,0),x=vector(inputs*4),c=vector(16),aux=vector(16);
  const extents=[1+choice(54),1+choice(54),1+choice(54),1+choice(54)];
  for(let d=0;d<4;d++){
    const [dx,dy]=dirs[d];
    const distance=sign=>Math.min(dx?extents[sign>0?0:1]:Infinity,dy?extents[dy*sign>0?2:3]:Infinity);
    let l=distance(-1),h=distance(1);
    const left=image(-dx*l,-dy*l),right=image(dx*h,dy*h);
    const missing=next()<.105;
    if(missing){
      if(next()<.5){left.splice(0,4,...right);l=h}
      else{right.splice(0,4,...left);h=l}
    }
    for(let k=0;k<4;k++){
      c[4*d+k]=(h*left[k]+l*right[k])/(l+h);
      aux[4*d]=Math.max(aux[4*d],Math.abs(left[k]-right[k]));
    }
    aux[4*d+1]=Math.abs(l-h)/(l+h);
    aux[4*d+2]=(l+h)/(l+h+24);
    aux[4*d+3]=+missing;
  }
  features(c,aux,x);
  return {x,c,truth};
}
const batch=64, trainCount=16384,testCount=2048,epochs=12;
const training=Array.from({length:trainCount},sample);
const test=Array.from({length:testCount},sample);
const w=vector(count), g=vector(count), m=vector(count), v=vector(count);
const act=vector(4*hidden),p=vector(4),pred=vector(3);
for(let i=0;i<count;i++)w[i]=(next()-.5)*.54;
let step=0;
function loss({x,c,truth},training,uniform=false){
  if(uniform)p.fill(.25);else forward(x,w,act,p);
  let err=0;
  for(let k=0;k<3;k++){
    let value=0;
    for(let d=0;d<4;d++)value+=p[d]*c[d*4+k];
    pred[k]=value;err+=(value-truth[k])**2;
  }
  if(training)for(let d=0;d<4;d++){
    let delta=0;
    for(let k=0;k<3;k++)delta+=(pred[k]-truth[k])*(c[4*d+k]-pred[k]);
    delta*=p[d]*2/3;
    for(let i=0;i<hidden;i++){
      const a=act[d*hidden+i],j=i*stride,u=delta*w[j+inputs+1]*(1-Math.abs(a))**2;
      g[j+inputs+1]+=delta*a;
      g[j+inputs]+=u;
      for(let k=0;k<inputs;k++)g[j+k]+=u*x[d*inputs+k];
    }
  }
  return err/3;
}
for(let epoch=0;epoch<epochs;epoch++){
  for(let i=training.length-1;i>0;i--){
    const j=choice(i+1);
    [training[i],training[j]]=[training[j],training[i]];
  }
  for(let k=0;k<training.length;k+=batch){
    g.fill(0);
    for(let t=0;t<batch;t++)loss(training[k+t],true);
    step++;
    for(let j=0;j<count;j++){
      const grad=g[j]/batch+1e-6*w[j];
      m[j]=m[j]*.9+grad*.1;v[j]=v[j]*.999+.001*grad*grad;
      const rate=.014*(1-epoch/(epochs+1));
      w[j]-=rate*m[j]/(1-.9**step)/(Math.sqrt(v[j]/(1-.999**step))+1e-8);
    }
  }
}
for(let j=0;j<count;j++)w[j]=+w[j].toFixed(5);
const mse=uniform=>+(test.reduce((sum,item)=>sum+loss(item,false,uniform),0)/testCount).toFixed(8);
const metrics={equalWeightMSE:mse(true),learnedMSE:mse(false)};
assert(metrics.learnedMSE<metrics.equalWeightMSE*.90);
const model={id:'inpaint',version:'1.8.0',inputs,hidden,directions:4,seed,trainCount,testCount,epochs,metrics,weights:Array.from(w)};
const data=JSON.stringify(model,null,2)+'\n',file=new URL('model.json',import.meta.url);
if(process.argv.includes('--check'))assert.equal(readFileSync(file,'utf8'),data);
else writeFileSync(file,data);
console.log('Held-out synthetic RGB error',metrics);
