// MIT · Model4Agent. Shared by the trainer and the verified CPU worker.
// The hidden layer is a shared 1×1 convolution over the four directional samples.
export function createModel() {
  const inputs=8, hidden=12, stride=inputs+2, count=hidden*stride;
  const dist=(c,i,j)=>Math.max(Math.abs(c[i]-c[j]),Math.abs(c[i+1]-c[j+1]),
    Math.abs(c[i+2]-c[j+2]),Math.abs(c[i+3]-c[j+3]));
  function features(c, aux, x) {
    for(let d=0;d<4;d++){
      const p=4*d, k=d*inputs;
      let closest=1,total=0;
      for(let j=0;j<4;j++)if(j!==d){
        const diff=dist(c,p,4*j);
        total+=diff;closest=Math.min(closest,diff);
      }
      x[k]=aux[p];
      x[k+1]=Math.sqrt(aux[p]);
      x[k+2]=aux[p+1];
      x[k+3]=aux[p+2];
      x[k+4]=aux[p+3];
      x[k+5]=closest;
      x[k+6]=total/3;
      x[k+7]=d<2?0:1;
    }
  }
  function forward(x,w,act,prob){
    let hi=-Infinity;
    for(let d=0;d<4;d++){
      let s=0;
      for(let i=0;i<hidden;i++){
        const j=i*stride;
        let v=w[j+inputs];
        for(let u=0;u<inputs;u++)v+=x[d*inputs+u]*w[j+u];
        const a=v/(1+Math.abs(v));
        act[d*hidden+i]=a;
        s+=w[j+inputs+1]*a;
      }
      prob[d]=s;hi=Math.max(hi,s);
    }
    let sum=0;
    for(let d=0;d<4;d++)sum+=prob[d]=Math.exp(prob[d]-hi);
    for(let d=0;d<4;d++)prob[d]/=sum;
  }
  return {features,forward,inputs,hidden,stride,count};
}
